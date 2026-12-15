"use strict";
// @ts-check
// Kujtesat automatike të pagesave me email: një herë para afatit dhe disa herë
// pas afatit. Çdo faturë mban mend kur është kujtuar, që asnjë prind të mos
// marrë të njëjtën kujtesë dy herë.
const {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Req,
  Injectable,
  Logger,
  ServiceUnavailableException,
  ConflictException,
} = require("@nestjs/common");
const { IsBoolean, IsInt, Min, Max } = require("class-validator");
const { Cron } = require("@nestjs/schedule");
const { Throttle } = require("@nestjs/throttler");
const { __decorate, __metadata, __param } = require("tslib");
const { Prisma } = require("@prisma/client");
const { PrismaService } = require("../common/prisma.service");
const { Roles } = require("../auth/auth");
const { audit, today, calendarDate } = require("../common/finance");
const { mailer, SCHOOL } = require("./notifications");

const SETTINGS_KEY = "payment-reminders";
const LAST_RUN_KEY = "payment-reminders:last-run";
const DAY = 86400000;

/** @typedef {{ enabled: boolean, daysBefore: number, repeatDays: number, maxOverdue: number }} ReminderSettings */

/** @type {ReminderSettings} */
const DEFAULTS = {
  enabled: false,
  daysBefore: 3,
  repeatDays: 7,
  maxOverdue: 3,
};

/**
 * Cila kujtesë i takon faturës sot: "UPCOMING", "OVERDUE" ose null.
 * @param {{ dueDate: Date, remindedUpcomingAt: Date | null, overdueReminders: number, lastReminderAt: Date | null }} invoice
 * @param {Date} day data e sotme (UTC, pa orë)
 * @param {ReminderSettings} settings
 */
function reminderKind(invoice, day, settings) {
  const due = invoice.dueDate.getTime();
  const now = day.getTime();
  if (due >= now) {
    if (
      settings.daysBefore > 0 &&
      !invoice.remindedUpcomingAt &&
      due - now <= settings.daysBefore * DAY
    )
      return "UPCOMING";
    return null;
  }
  if (invoice.overdueReminders >= settings.maxOverdue) return null;
  if (
    invoice.lastReminderAt &&
    invoice.overdueReminders > 0 &&
    now -
      calendarDate(
        invoice.lastReminderAt.toISOString().slice(0, 10),
      ).getTime() <
      settings.repeatDays * DAY
  )
    return null;
  return "OVERDUE";
}

const euro = (/** @type {Prisma.Decimal} */ value) => `${value.toFixed(2)} €`;
const isoDay = (/** @type {Date} */ value) => value.toISOString().slice(0, 10);

/**
 * @param {any} student
 * @param {any[]} invoices të gjitha faturat e hapura të nxënësit
 * @param {"UPCOMING" | "OVERDUE"} kind
 */
function reminderMessage(student, invoices, kind) {
  const name = `${student.firstName} ${student.lastName}`;
  const total = invoices.reduce(
    (sum, invoice) => sum.plus(invoice.amount.minus(invoice.paidAmount)),
    new Prisma.Decimal(0),
  );
  const lines = invoices.map(
    (invoice) =>
      `• ${invoice.number} · ${invoice.courseName} · ${invoice.period} · mbetja ${euro(
        invoice.amount.minus(invoice.paidAmount),
      )} · afati ${isoDay(invoice.dueDate)}`,
  );
  const overdue = kind === "OVERDUE";
  return {
    subject: overdue
      ? `${SCHOOL}: pagesë me vonesë për ${name}`
      : `${SCHOOL}: kujtesë për pagesën e ${name}`,
    text: [
      `Të nderuar ${student.parentName},`,
      "",
      overdue
        ? `Ju njoftojmë se afati i pagesës për ${name} ka kaluar. Faturat e hapura:`
        : `Ju kujtojmë se afati i pagesës për ${name} po afrohet. Faturat e hapura:`,
      ...lines,
      "",
      `Totali për pagesë: ${euro(total)}.`,
      "Nëse e keni kryer pagesën, ju lutemi injorojeni këtë mesazh.",
      "",
      `Me respekt,\n${SCHOOL}`,
    ].join("\n"),
  };
}

/** @param {unknown} value */
function cleanSettings(value) {
  const raw = /** @type {Partial<ReminderSettings>} */ (
    value && typeof value === "object" ? value : {}
  );
  return { ...DEFAULTS, ...raw };
}

class ReminderSettingsDto {}
__decorate(
  [IsBoolean(), __metadata("design:type", Boolean)],
  ReminderSettingsDto.prototype,
  "enabled",
);
for (const [field, min, max] of [
  ["daysBefore", 0, 14],
  ["repeatDays", 1, 30],
  ["maxOverdue", 0, 10],
])
  __decorate(
    [IsInt(), Min(min), Max(max), __metadata("design:type", Number)],
    ReminderSettingsDto.prototype,
    field,
  );

let ReminderService = class ReminderService {
  /** @param {PrismaService} db */
  constructor(db) {
    this.db = db;
    this.running = false;
    this.logger = new Logger("PaymentReminders");
  }
  async settings() {
    const row = await this.db.appSetting.findUnique({
      where: { key: SETTINGS_KEY },
    });
    return cleanSettings(row?.value);
  }
  async lastRun() {
    const row = await this.db.appSetting.findUnique({
      where: { key: LAST_RUN_KEY },
    });
    return row?.value ?? null;
  }
  /**
   * @param {ReminderSettings} value
   * @param {string} userId
   */
  async save(value, userId) {
    const settings = cleanSettings(value);
    await this.db.$transaction(async (tx) => {
      await tx.appSetting.upsert({
        where: { key: SETTINGS_KEY },
        create: { key: SETTINGS_KEY, value: settings, updatedById: userId },
        update: { value: settings, updatedById: userId },
      });
      await audit(tx, userId, "REMINDER_SETTINGS", null, settings);
    });
    return settings;
  }
  /**
   * Dërgon kujtesat që u takojnë sot. Fatura shënohet vetëm kur email-i
   * dërgohet me sukses, që dështimet të provohen sërish nesër.
   * @param {string | null} userId null kur e nis orari automatik
   * @param {string} [day] data YYYY-MM-DD (për teste)
   */
  async run(userId, day = today()) {
    if (this.running)
      throw new ConflictException("Kujtesat po dërgohen tashmë. Prisni pak.");
    const mail = mailer();
    if (!mail)
      throw new ServiceUnavailableException(
        "Email-i nuk është konfiguruar. Vendosni SMTP_HOST, SMTP_USER, SMTP_PASS dhe SMTP_FROM në server.",
      );
    this.running = true;
    try {
      const settings = await this.settings();
      const date = calendarDate(day);
      const open = await this.db.invoice.findMany({
        where: {
          status: { in: ["UNPAID", "PARTIAL"] },
          dueDate: {
            lte: new Date(date.getTime() + settings.daysBefore * DAY),
          },
        },
        orderBy: [{ dueDate: "asc" }, { number: "asc" }],
        include: { student: true },
      });
      /** @type {Map<string, { student: any, due: any[], kind: "UPCOMING" | "OVERDUE" }>} */
      const byStudent = new Map();
      for (const invoice of open) {
        const kind = reminderKind(invoice, date, settings);
        if (!kind) continue;
        const entry = byStudent.get(invoice.studentId) ?? {
          student: invoice.student,
          due: [],
          kind,
        };
        entry.due.push({ id: invoice.id, kind });
        if (kind === "OVERDUE") entry.kind = "OVERDUE";
        byStudent.set(invoice.studentId, entry);
      }
      const summary = {
        at: new Date().toISOString(),
        day,
        trigger: userId ? "MANUAL" : "AUTO",
        students: byStudent.size,
        sent: 0,
        failed: 0,
        noEmail: 0,
        invoices: 0,
      };
      for (const { student, due, kind } of byStudent.values()) {
        if (!student.parentEmail) {
          summary.noEmail++;
          continue;
        }
        const invoices = open.filter(
          (invoice) =>
            invoice.studentId === student.id &&
            invoice.dueDate.getTime() <=
              date.getTime() + settings.daysBefore * DAY,
        );
        const message = reminderMessage(student, invoices, kind);
        let status = "SENT";
        let error = null;
        try {
          await mail.sendMail({
            from: process.env.SMTP_FROM || process.env.SMTP_USER,
            to: student.parentEmail,
            subject: message.subject,
            text: message.text,
          });
        } catch (e) {
          status = "FAILED";
          error = (e instanceof Error ? e.message : "Gabim").slice(0, 500);
        }
        const now = new Date();
        await this.db.$transaction(async (tx) => {
          await tx.notification.create({
            data: {
              studentId: student.id,
              userId,
              type: `REMINDER_${kind}`,
              recipient: student.parentEmail,
              subject: message.subject,
              status: /** @type {"SENT" | "FAILED"} */ (status),
              error,
            },
          });
          if (status !== "SENT") return;
          for (const item of due)
            await tx.invoice.update({
              where: { id: item.id },
              data:
                item.kind === "UPCOMING"
                  ? { remindedUpcomingAt: now, lastReminderAt: now }
                  : {
                      overdueReminders: { increment: 1 },
                      lastReminderAt: now,
                    },
            });
        });
        if (status === "SENT") {
          summary.sent++;
          summary.invoices += due.length;
        } else summary.failed++;
      }
      await this.db.$transaction(async (tx) => {
        await tx.appSetting.upsert({
          where: { key: LAST_RUN_KEY },
          create: { key: LAST_RUN_KEY, value: summary, updatedById: userId },
          update: { value: summary, updatedById: userId },
        });
        await audit(tx, userId, "REMINDERS_RUN", null, summary);
      });
      return summary;
    } finally {
      this.running = false;
    }
  }
  // Çdo ditë në 09:00 (ora e Kosovës), vetëm kur admini i ka aktivizuar.
  async scheduled() {
    try {
      if (!(await this.settings()).enabled || !mailer()) return;
      const summary = await this.run(null);
      this.logger.log(
        `Kujtesa: ${summary.sent} dërguar, ${summary.failed} dështuan, ${summary.noEmail} pa email.`,
      );
    } catch (e) {
      this.logger.error(e instanceof Error ? e.message : String(e));
    }
  }
};
__decorate(
  [
    Cron("0 0 9 * * *", { timeZone: "Europe/Tirane" }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise),
  ],
  ReminderService.prototype,
  "scheduled",
  null,
);
ReminderService = __decorate(
  [Injectable(), __metadata("design:paramtypes", [PrismaService])],
  ReminderService,
);

class ReminderController {
  /** @param {any} reminders */
  constructor(reminders) {
    this.reminders = reminders;
  }
  async get() {
    const [settings, lastRun] = await Promise.all([
      this.reminders.settings(),
      this.reminders.lastRun(),
    ]);
    return { settings, lastRun, emailConfigured: Boolean(mailer()) };
  }
  /** @param {ReminderSettings} dto @param {any} req */
  save(dto, req) {
    return this.reminders.save(dto, req.user.id);
  }
  /** @param {any} req */
  run(req) {
    return this.reminders.run(req.user.id);
  }
}
__decorate(
  [Get(), __metadata("design:paramtypes", [])],
  ReminderController.prototype,
  "get",
  null,
);
__decorate(
  [
    Patch(),
    Roles("ADMIN"),
    __param(0, Body()),
    __param(1, Req()),
    __metadata("design:paramtypes", [ReminderSettingsDto, Object]),
  ],
  ReminderController.prototype,
  "save",
  null,
);
__decorate(
  [
    Post("run"),
    Roles("ADMIN"),
    Throttle({ default: { limit: 5, ttl: 60000 } }),
    __param(0, Req()),
    __metadata("design:paramtypes", [Object]),
  ],
  ReminderController.prototype,
  "run",
  null,
);
__decorate(
  [
    Controller("notifications/reminders"),
    Roles("ADMIN", "FINANCE"),
    __metadata("design:paramtypes", [ReminderService]),
  ],
  ReminderController,
);

module.exports = {
  ReminderService,
  ReminderController,
  reminderKind,
  reminderMessage,
  DEFAULTS,
};
