"use strict";
// Njoftime me email për prindërit: faturat e papaguara dhe mungesat mujore.
const {
  Controller,
  Get,
  Post,
  Body,
  Query,
  Req,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} = require("@nestjs/common");
const {
  IsIn,
  IsOptional,
  IsUUID,
  Matches,
  IsBoolean,
} = require("class-validator");
const { Throttle } = require("@nestjs/throttler");
const { __decorate, __metadata, __param } = require("tslib");
const nodemailer = require("nodemailer");
const { Prisma } = require("@prisma/client");
const { PrismaService } = require("../common/prisma.service");
const { Roles } = require("../auth/auth");
const { audit, today, calendarDate } = require("../common/finance");

const SCHOOL = process.env.SCHOOL_NAME?.trim() || "Shkolla Digjitale Prizren";
// Mos e dërgo të njëjtin njoftim dy herë brenda kësaj kohe.
const RESEND_HOURS = 20;

class SendDto {}
__decorate(
  [IsUUID(), __metadata("design:type", String)],
  SendDto.prototype,
  "studentId",
);
__decorate(
  [IsIn(["INVOICES", "ATTENDANCE"]), __metadata("design:type", String)],
  SendDto.prototype,
  "type",
);
__decorate(
  [IsOptional(), Matches(/^\d{4}-\d{2}$/), __metadata("design:type", String)],
  SendDto.prototype,
  "period",
);

class BatchDto {}
__decorate(
  [IsOptional(), IsBoolean(), __metadata("design:type", Boolean)],
  BatchDto.prototype,
  "overdueOnly",
);

class ListQuery {}
__decorate(
  [IsUUID(), __metadata("design:type", String)],
  ListQuery.prototype,
  "studentId",
);

let transport;
function mailer() {
  if (transport !== undefined) return transport;
  if (process.env.NOTIFY_TRANSPORT === "json")
    transport = nodemailer.createTransport({ jsonTransport: true });
  else if (process.env.SMTP_HOST?.trim())
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST.trim(),
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    });
  else transport = null;
  return transport;
}

const euro = (value) => `${value.toFixed(2)} €`;
const day = (value) => value.toISOString().slice(0, 10);

async function invoiceMessage(db, student) {
  const invoices = await db.invoice.findMany({
    where: { studentId: student.id, status: { in: ["UNPAID", "PARTIAL"] } },
    orderBy: { dueDate: "asc" },
  });
  if (!invoices.length) return null;
  const lines = invoices.map(
    (invoice) =>
      `• ${invoice.number} · ${invoice.courseName} · ${invoice.period} · mbetja ${euro(
        invoice.amount.minus(invoice.paidAmount),
      )} · afati ${day(invoice.dueDate)}`,
  );
  const total = invoices.reduce(
    (sum, invoice) => sum.plus(invoice.amount.minus(invoice.paidAmount)),
    new Prisma.Decimal(0),
  );
  return {
    subject: `${SCHOOL}: fatura të papaguara për ${student.firstName} ${student.lastName}`,
    text: [
      `Të nderuar ${student.parentName},`,
      "",
      `${student.firstName} ${student.lastName} ka këto fatura të papaguara:`,
      ...lines,
      "",
      `Totali për pagesë: ${euro(total)}.`,
      "Nëse e keni kryer pagesën, ju lutemi injorojeni këtë mesazh.",
      "",
      `Me respekt,\n${SCHOOL}`,
    ].join("\n"),
  };
}

async function attendanceMessage(db, student, period) {
  const rows = await db.monthlyAttendance.findMany({
    where: { studentId: student.id, period },
    include: { course: { select: { name: true } } },
  });
  if (!rows.length) return null;
  const lines = rows.map(
    (row) =>
      `• ${row.course.name}: ${row.totalLessons - row.absences} prezent nga ${row.totalLessons} orë · ${row.absences} mungesa (${row.excusedAbsences} të arsyetuara)`,
  );
  return {
    subject: `${SCHOOL}: vijueshmëria e ${student.firstName} për ${period}`,
    text: [
      `Të nderuar ${student.parentName},`,
      "",
      `Vijueshmëria e ${student.firstName} ${student.lastName} për muajin ${period}:`,
      ...lines,
      "",
      `Me respekt,\n${SCHOOL}`,
    ].join("\n"),
  };
}

class NotificationsController {
  constructor(db) {
    this.db = db;
  }
  status() {
    return { configured: Boolean(mailer()) };
  }
  list(q) {
    return this.db.notification.findMany({
      where: { studentId: q.studentId },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { user: { select: { name: true } } },
    });
  }
  async send(dto, req) {
    const student = await this.db.student.findUnique({
      where: { id: dto.studentId },
    });
    if (!student) throw new NotFoundException("Nxënësi nuk u gjet.");
    const result = await this.deliver(
      student,
      dto.type,
      dto.period ?? today().slice(0, 7),
      req.user.id,
      false,
    );
    if (result.skipped) throw new BadRequestException(result.skipped);
    if (result.status === "FAILED")
      throw new ServiceUnavailableException(
        "Email-i nuk u dërgua: " + result.error,
      );
    return result;
  }
  async batch(dto, req) {
    const where = { status: { in: ["UNPAID", "PARTIAL"] } };
    if (dto.overdueOnly) where.dueDate = { lt: calendarDate(today()) };
    const ids = await this.db.invoice.findMany({
      where,
      distinct: ["studentId"],
      select: { studentId: true },
    });
    const students = await this.db.student.findMany({
      where: { id: { in: ids.map((row) => row.studentId) } },
    });
    const summary = { sent: 0, failed: 0, skipped: 0, noEmail: 0 };
    for (const student of students) {
      if (!student.parentEmail) {
        summary.noEmail++;
        continue;
      }
      const result = await this.deliver(
        student,
        "INVOICES",
        null,
        req.user.id,
        true,
      );
      if (result.skipped) summary.skipped++;
      else if (result.status === "SENT") summary.sent++;
      else summary.failed++;
    }
    await this.db.auditLog.create({
      data: {
        userId: req.user.id,
        action: "NOTIFY_BATCH",
        details: summary,
      },
    });
    return summary;
  }
  async deliver(student, type, period, userId, batch) {
    const mail = mailer();
    if (!mail)
      throw new ServiceUnavailableException(
        "Email-i nuk është konfiguruar. Vendosni SMTP_HOST, SMTP_USER, SMTP_PASS dhe SMTP_FROM në server.",
      );
    if (!student.parentEmail)
      return { skipped: "Nxënësi nuk ka email të prindit." };
    const recent = await this.db.notification.findFirst({
      where: {
        studentId: student.id,
        type,
        status: "SENT",
        createdAt: { gt: new Date(Date.now() - RESEND_HOURS * 3600000) },
      },
    });
    if (recent && batch)
      return { skipped: "Njoftimi është dërguar së fundmi." };
    const message =
      type === "INVOICES"
        ? await invoiceMessage(this.db, student)
        : await attendanceMessage(this.db, student, period);
    if (!message)
      return {
        skipped:
          type === "INVOICES"
            ? "Nxënësi nuk ka fatura të papaguara."
            : "Nuk ka të dhëna vijueshmërie për këtë muaj.",
      };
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
    return this.db.$transaction(async (tx) => {
      const notification = await tx.notification.create({
        data: {
          studentId: student.id,
          userId,
          type,
          recipient: student.parentEmail,
          subject: message.subject,
          status,
          error,
        },
      });
      await audit(tx, userId, "NOTIFY_" + type, student.id, {
        status,
        recipient: student.parentEmail,
      });
      return notification;
    });
  }
}
__decorate(
  [Get("status"), __metadata("design:paramtypes", [])],
  NotificationsController.prototype,
  "status",
  null,
);
__decorate(
  [Get(), __param(0, Query()), __metadata("design:paramtypes", [ListQuery])],
  NotificationsController.prototype,
  "list",
  null,
);
__decorate(
  [
    Post(),
    Throttle({ default: { limit: 30, ttl: 60000 } }),
    __param(0, Body()),
    __param(1, Req()),
    __metadata("design:paramtypes", [SendDto, Object]),
  ],
  NotificationsController.prototype,
  "send",
  null,
);
__decorate(
  [
    Post("unpaid"),
    Roles("ADMIN"),
    Throttle({ default: { limit: 2, ttl: 60000 } }),
    __param(0, Body()),
    __param(1, Req()),
    __metadata("design:paramtypes", [BatchDto, Object]),
  ],
  NotificationsController.prototype,
  "batch",
  null,
);
__decorate(
  [
    Controller("notifications"),
    Roles("ADMIN", "FINANCE"),
    __metadata("design:paramtypes", [PrismaService]),
  ],
  NotificationsController,
);
module.exports = {
  NotificationsController,
  invoiceMessage,
  attendanceMessage,
  mailer,
  SCHOOL,
};
