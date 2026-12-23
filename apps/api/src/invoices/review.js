"use strict";
const {
  invoicesByMonth,
  registrationDeadline,
  discountFor,
} = require("../common/billing");
const { issueInvoice } = require("./issue");
const { createHash } = require("node:crypto");
const {
  Controller,
  Get,
  Post,
  Query,
  Body,
  Req,
  BadRequestException,
  ConflictException,
} = require("@nestjs/common");
const { IsString, IsUUID, MaxLength, Matches } = require("class-validator");
const { __decorate, __metadata, __param } = require("tslib");
const { Roles } = require("../auth/auth");
const { PrismaService } = require("../common/prisma.service");
const { ListQuery, pagination } = require("../common/query");
const {
  periodDates,
  today,
  atomic,
  money,
  audit,
} = require("../common/finance");

// Kërkimi i injoron ë/ç dhe shkronjat e mëdha.
const fold = (value) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
function shiftPeriod(period, months) {
  const { first } = periodDates(period);
  first.setUTCMonth(first.getUTCMonth() + months);
  return first.toISOString().slice(0, 7);
}
function checkPeriod(period) {
  const dates = periodDates(period);
  if (period > shiftPeriod(today().slice(0, 7), 1))
    throw new BadRequestException(
      "Mund të përgatitni faturat deri në muajin e ardhshëm.",
    );
  return dates;
}
function attendanceData(row) {
  return row
    ? {
        period: row.period,
        totalLessons: row.totalLessons,
        absences: row.absences,
        excusedAbsences: row.excusedAbsences,
        sourceCounts: row.sourceCounts ?? null,
        sourceFile: row.sourceFile ?? null,
        updatedAt: row.updatedAt.toISOString(),
      }
    : null;
}
function billingStatus({
  enrollment,
  invoice,
  previousInvoice,
  period,
  studentStatus = "ACTIVE",
}) {
  if (invoice && invoice.status !== "VOID") return "INVOICED";
  if (!enrollment) return "NO_ENROLLMENT";
  if (studentStatus !== "ACTIVE") return "INACTIVE";
  const firstMonth = enrollment.startDate.toISOString().slice(0, 7) === period;
  if (
    period > today().slice(0, 7) &&
    !firstMonth &&
    !["PAID", "VOID"].includes(previousInvoice?.status)
  )
    return previousInvoice ? "PREVIOUS_UNPAID" : "PREVIOUS_MISSING";
  return "READY";
}
// `enrollmentId` e kufizon llogaritjen te një nxënës; `waiting` numëron ata që presin muajin paraprak.
async function pendingFor(db, period, { enrollmentId, waiting } = {}) {
  const { first, last } = checkPeriod(period);
  const previousPeriod = shiftPeriod(period, -1);
  const enrollments = await db.enrollment.findMany({
    where: {
      startDate: { lte: last },
      OR: [{ endDate: null }, { endDate: { gte: first } }],
      student: {
        status: "ACTIVE",
        ...(enrollmentId
          ? { enrollments: { some: { id: enrollmentId } } }
          : {}),
      },
    },
    include: {
      student: true,
      course: true,
      group: { include: { instructor: true } },
    },
    orderBy: [{ startDate: "asc" }, { id: "asc" }],
  });
  if (!enrollments.length) return [];
  const studentIds = [...new Set(enrollments.map((e) => e.studentId))];
  const [invoices, attendance, prices] = await Promise.all([
    db.invoice.findMany({
      where: {
        studentId: { in: studentIds },
        period: { in: [period, previousPeriod] },
      },
    }),
    db.monthlyAttendance.findMany({
      where: {
        studentId: { in: studentIds },
        period: { in: [period, previousPeriod] },
      },
    }),
    db.invoicePriceDraft.findMany({
      where: { enrollmentId: { in: enrollments.map((e) => e.id) }, period },
    }),
  ]);
  const priceMap = new Map(prices.map((p) => [p.enrollmentId, p]));
  const invoiceMap = invoicesByMonth(invoices);
  const attendanceMap = new Map(
    attendance.map((a) => [`${a.studentId}:${a.courseId}:${a.period}`, a]),
  );
  const seen = new Set(),
    result = [];
  for (const e of enrollments) {
    const key = `${e.studentId}:${e.courseId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const previous = invoiceMap.get(`${key}:${previousPeriod}`);
    // Kur rreshti është gati, fatura e këtij muaji mund të jetë vetëm e anuluar.
    const voided = invoiceMap.get(`${key}:${period}`);
    const status = billingStatus({
      enrollment: e,
      invoice: voided,
      previousInvoice: previous,
      period,
      studentStatus: e.student.status,
    });
    if (status !== "READY") {
      if (waiting && status === "PREVIOUS_UNPAID") waiting.unpaid++;
      if (waiting && status === "PREVIOUS_MISSING") waiting.missing++;
      continue;
    }
    const previousPaid = previous?.status === "PAID";
    const firstMonth = e.startDate.toISOString().slice(0, 7) === period;
    const currentAttendance = attendanceData(
      attendanceMap.get(`${key}:${period}`),
    );
    const previousAttendance = attendanceData(
      attendanceMap.get(`${key}:${previousPeriod}`),
    );
    const snapshot = {
      current: currentAttendance,
      previous: previousAttendance,
    };
    const dueDate = registrationDeadline(period, e.startDate);
    const savedPrice = priceMap.get(e.id);
    const discount = discountFor(e, period);
    const reviewToken = createHash("sha256")
      .update(
        JSON.stringify({
          id: e.id,
          dueDate,
          version: e.version,
          price: e.monthlyPrice.toFixed(2),
          discount: discount.toFixed(2),
          snapshot,
          savedPrice: savedPrice
            ? [
                savedPrice.version,
                savedPrice.amount.toFixed(2),
                savedPrice.notes,
              ]
            : null,
          voided: voided?.id ?? null,
          previous: previous
            ? [previous.id, previous.status, previous.paidAmount.toFixed(2)]
            : null,
        }),
      )
      .digest("hex");
    result.push({
      enrollmentId: e.id,
      createdAt: (e.createdAt ?? e.startDate).toISOString(),
      studentId: e.studentId,
      courseId: e.courseId,
      studentName: `${e.student.firstName} ${e.student.lastName}`,
      courseName: e.course.name,
      groupName: e.group.name,
      instructorName: e.group.instructor?.name ?? "",
      period,
      dueDate,
      monthlyPrice: e.monthlyPrice.toFixed(2),
      defaultAmount: e.monthlyPrice.minus(discount).toFixed(2),
      suggestedAmount: (
        savedPrice?.amount ?? e.monthlyPrice.minus(discount)
      ).toFixed(2),
      suggestedNotes: savedPrice?.notes ?? "",
      priceDraft: savedPrice
        ? {
            amount: savedPrice.amount.toFixed(2),
            notes: savedPrice.notes,
            version: savedPrice.version,
            updatedAt: savedPrice.updatedAt.toISOString(),
          }
        : null,
      voidedInvoice: voided
        ? { number: voided.number, reason: voided.voidReason ?? "" }
        : null,
      previousPeriod,
      previousStatus: previous?.status ?? "NONE",
      previousPaid,
      firstMonth,
      attendance: snapshot,
      reviewToken,
    });
  }
  return result.sort((a, b) =>
    a.studentName.localeCompare(b.studentName, "sq"),
  );
}

class ApproveInvoice {
  period;
  enrollmentId;
  amount;
  notes;
  reviewToken;
}
for (const field of ["period", "amount", "notes", "reviewToken"])
  __decorate(
    [
      IsString(),
      MaxLength(field === "notes" ? 500 : 100),
      __metadata("design:type", String),
    ],
    ApproveInvoice.prototype,
    field,
  );
__decorate(
  [IsUUID(), __metadata("design:type", String)],
  ApproveInvoice.prototype,
  "enrollmentId",
);
__decorate(
  [Matches(/^[a-f0-9]{64}$/)],
  ApproveInvoice.prototype,
  "reviewToken",
);

class InvoiceReviewController {
  constructor(db) {
    this.db = db;
  }
  async pending(q) {
    if (
      q.sort &&
      !/^(studentName|courseName|period|dueDate|createdAt|totalLessons|absences|present|monthlyPrice|suggestedAmount):(asc|desc)$/.test(
        q.sort,
      )
    )
      throw new BadRequestException("Renditja është e pavlefshme.");
    const period = q.period ?? today().slice(0, 7);
    const waiting = { unpaid: 0, missing: 0 };
    let rows = await pendingFor(this.db, period, { waiting });
    const search = fold(q.search?.trim() ?? "");
    if (search)
      rows = rows.filter((r) =>
        fold(`${r.studentName} ${r.courseName} ${r.groupName}`).includes(
          search,
        ),
      );
    if (q.studentId) rows = rows.filter((r) => r.studentId === q.studentId);
    const attendanceFor = (row) =>
      period > today().slice(0, 7)
        ? row.attendance.previous
        : (row.attendance.current ?? row.attendance.previous);
    const category = (row) => {
      const attendance = attendanceFor(row);
      if (!attendance) return "missing";
      return attendance.absences > 0 ? "absences" : "regular";
    };
    if (q.sourceFile)
      rows = rows.filter(
        (row) => attendanceFor(row)?.sourceFile === q.sourceFile,
      );
    const summary = { all: rows.length, absences: 0, missing: 0, regular: 0 };
    for (const row of rows) summary[category(row)]++;
    if (["absences", "missing", "regular"].includes(q.status))
      rows = rows.filter((row) => category(row) === q.status);
    if (q.sort) {
      const [key, direction] = q.sort.split(":");
      const value = (row) => {
        if (["totalLessons", "absences", "present"].includes(key)) {
          const attendance = attendanceFor(row);
          if (!attendance) return null;
          return key === "present"
            ? (attendance.sourceCounts?.present ??
                attendance.totalLessons - attendance.absences)
            : attendance[key];
        }
        return ["monthlyPrice", "suggestedAmount"].includes(key)
          ? Number(row[key])
          : row[key];
      };
      rows.sort((a, b) => {
        const left = value(a),
          right = value(b);
        if (left == null || right == null)
          return left == null && right == null
            ? a.enrollmentId.localeCompare(b.enrollmentId)
            : left == null
              ? 1
              : -1;
        const compared =
          typeof left === "number"
            ? left - right
            : String(left).localeCompare(String(right), "sq", {
                numeric: true,
              });
        return (
          compared * (direction === "asc" ? 1 : -1) ||
          a.enrollmentId.localeCompare(b.enrollmentId)
        );
      });
    }
    return {
      ...pagination(
        rows.length,
        q,
        rows.slice((q.page - 1) * q.limit, q.page * q.limit),
      ),
      period,
      summary,
      waiting,
    };
  }
  async reminders() {
    const current = today().slice(0, 7),
      next = shiftPeriod(current, 1);
    const [a, b] = await Promise.all([
      pendingFor(this.db, current),
      pendingFor(this.db, next),
    ]);
    return {
      current: { period: current, count: a.length },
      next: { period: next, count: b.length },
      total: a.length + b.length,
    };
  }
  async approve(dto, req) {
    const amount = money(dto.amount);
    checkPeriod(dto.period);
    return atomic(this.db, async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(612040)`;
      const pending = (
        await pendingFor(tx, dto.period, { enrollmentId: dto.enrollmentId })
      ).find((r) => r.enrollmentId === dto.enrollmentId);
      if (!pending)
        throw new ConflictException(
          "Regjistrimi nuk është më për aprovim. Rifreskoni listën.",
        );
      if (pending.reviewToken !== dto.reviewToken)
        throw new ConflictException(
          "Mungesat ose regjistrimi kanë ndryshuar. Rifreskoni dhe kontrolloni sërish.",
        );
      if (amount.gt(pending.monthlyPrice))
        throw new BadRequestException(
          "Shuma nuk mund të tejkalojë çmimin mujor.",
        );
      const notes =
        dto.notes.trim() ||
        (amount.eq(pending.suggestedAmount) ? pending.suggestedNotes : "");
      if (!amount.eq(pending.defaultAmount) && !notes)
        throw new BadRequestException(
          "Shkruani arsyen e ndryshimit të shumës.",
        );
      const e = await tx.enrollment.findUniqueOrThrow({
        where: { id: dto.enrollmentId },
      });
      return issueInvoice(tx, e, pending, amount, notes, req.user.id);
    });
  }
  async savePrice(dto, req) {
    const amount = money(dto.amount);
    checkPeriod(dto.period);
    return atomic(this.db, async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(612040)`;
      const pending = (
        await pendingFor(tx, dto.period, { enrollmentId: dto.enrollmentId })
      ).find((r) => r.enrollmentId === dto.enrollmentId);
      if (!pending || pending.reviewToken !== dto.reviewToken)
        throw new ConflictException(
          "Të dhënat ose çmimi kanë ndryshuar. Rifreskoni listën dhe kontrolloni sërish.",
        );
      if (amount.gt(pending.monthlyPrice))
        throw new BadRequestException(
          "Shuma nuk mund të tejkalojë çmimin mujor.",
        );
      if (!amount.eq(pending.defaultAmount) && !dto.notes.trim())
        throw new BadRequestException(
          "Shkruani arsyen e ndryshimit të shumës.",
        );
      const saved = await tx.invoicePriceDraft.upsert({
        where: {
          enrollmentId_period: {
            enrollmentId: dto.enrollmentId,
            period: dto.period,
          },
        },
        create: {
          enrollmentId: dto.enrollmentId,
          period: dto.period,
          amount,
          notes: dto.notes.trim(),
          updatedById: req.user.id,
        },
        update: {
          amount,
          notes: dto.notes.trim(),
          updatedById: req.user.id,
          version: { increment: 1 },
        },
      });
      await audit(tx, req.user.id, "INVOICE_PRICE_UPDATE", saved.id);
      return (
        await pendingFor(tx, dto.period, { enrollmentId: dto.enrollmentId })
      ).find((r) => r.enrollmentId === dto.enrollmentId);
    });
  }
}
__decorate(
  [
    Post("price"),
    Roles("ADMIN"),
    __param(0, Body()),
    __param(1, Req()),
    __metadata("design:paramtypes", [ApproveInvoice, Object]),
  ],
  InvoiceReviewController.prototype,
  "savePrice",
  null,
);
__decorate(
  [
    Get("pending"),
    __param(0, Query()),
    __metadata("design:paramtypes", [ListQuery]),
  ],
  InvoiceReviewController.prototype,
  "pending",
  null,
);
__decorate(
  [Get("reminders")],
  InvoiceReviewController.prototype,
  "reminders",
  null,
);
__decorate(
  [
    Post("approve"),
    Roles("ADMIN"),
    __param(0, Body()),
    __param(1, Req()),
    __metadata("design:paramtypes", [ApproveInvoice, Object]),
  ],
  InvoiceReviewController.prototype,
  "approve",
  null,
);
__decorate(
  [
    Controller("invoice-review"),
    Roles("ADMIN", "FINANCE"),
    __metadata("design:paramtypes", [PrismaService]),
  ],
  InvoiceReviewController,
);
module.exports = {
  InvoiceReviewController,
  pendingFor,
  shiftPeriod,
  checkPeriod,
  billingStatus,
};
