"use strict";
// Përgjigjet e asistentit nga databaza. Vetëm lexim: asnjë funksion këtu nuk shkruan.
const { Prisma } = require("@prisma/client");
const { today, calendarDate, periodDates } = require("../common/finance");
const { ReportService } = require("../reports/reports");
const { activeEnrollment } = require("../students/helpers");

const LIMIT = 10;
const plain = (text) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const matches = (text, search) => {
  const target = plain(text);
  return plain(search ?? "")
    .split(/\s+/)
    .every((term) => target.includes(term));
};
const dayText = (value) =>
  (typeof value === "string" ? value : value.toISOString().slice(0, 10))
    .split("-")
    .reverse()
    .join(".");
const lateDays = (dueDate) =>
  Math.round((calendarDate(today()).getTime() - dueDate.getTime()) / 86400000);
const shown = (total, english) =>
  total <= LIMIT
    ? ""
    : english
      ? ` Showing the first ${LIMIT}.`
      : ` Po shfaqen ${LIMIT} të parët.`;

// Borxhet e hapura, më të vjetrat të parat.
async function openDebts(db, { search, period, overdueOnly } = {}) {
  const report = await new ReportService(db).debts({
    ...(period ? { period } : {}),
    ...(overdueOnly ? { status: "OVERDUE" } : {}),
  });
  return report.items
    .filter((row) => matches(row.studentName, search))
    .sort(
      (a, b) =>
        a.oldestDue - b.oldestDue ||
        Number(b.amount) - Number(a.amount) ||
        a.studentName.localeCompare(b.studentName),
    );
}
function debtRow(row, english) {
  const late = lateDays(row.oldestDue);
  const months = row.invoices.length;
  return {
    id: row.studentId,
    name: row.studentName,
    detail: [
      `${row.amount} €`,
      english
        ? `${months} ${months === 1 ? "invoice" : "invoices"}`
        : `${months} ${months === 1 ? "faturë" : "fatura"}`,
      late > 0
        ? english
          ? `${late} days late`
          : `${late} ditë vonesë`
        : `${english ? "due" : "afati"} ${dayText(row.oldestDue)}`,
    ].join(" · "),
    debt: {
      studentName: row.studentName,
      parentName: row.parentName,
      parentPhone: row.parentPhone,
      amount: row.amount,
      invoices: row.invoices.map((invoice) => ({
        studentName: invoice.studentName,
        number: invoice.number,
        period: invoice.period,
        dueDate: invoice.dueDate,
        balance: invoice.balance,
      })),
    },
  };
}

async function debts(db, plan, english) {
  const over = plan.minAmount ? new Prisma.Decimal(plan.minAmount) : null;
  const rows = (await openDebts(db, plan)).filter(
    (row) => !over || over.lt(row.amount),
  );
  const total = rows
    .reduce((sum, row) => sum.plus(row.amount), new Prisma.Decimal(0))
    .toFixed(2);
  const filters = [
    plan.search && `"${plan.search}"`,
    plan.period && dayText(plan.period),
    over && `${english ? "over" : "mbi"} ${over.toFixed(2)} €`,
    plan.overdueOnly && (english ? "overdue only" : "vetëm me vonesë"),
  ].filter(Boolean);
  const scope = filters.length ? ` (${filters.join(", ")})` : "";
  const gaps = plan.period
    ? english
      ? " Only issued invoices are counted."
      : " Llogariten vetëm faturat e lëshuara."
    : "";
  if (!rows.length)
    return {
      reply:
        (english
          ? `No open debts found${scope}.`
          : `Nuk u gjet asnjë borxh i hapur${scope}.`) + gaps,
      students: [],
    };
  return {
    reply:
      (english
        ? `${rows.length} ${rows.length === 1 ? "student has" : "students have"} open debt${scope}: ${total} € in total. Oldest first.`
        : `${rows.length} nxënës ${rows.length === 1 ? "ka" : "kanë"} borxh të hapur${scope}: gjithsej ${total} €. Më të vjetrat janë të parat.`) +
      gaps +
      shown(rows.length, english),
    students: rows.slice(0, LIMIT).map((row) => debtRow(row, english)),
  };
}

async function paymentsSummary(db, plan, english) {
  const day = today();
  let first, last, label;
  if (plan.from || plan.to) {
    const from = plan.from ?? plan.to,
      to = plan.to ?? plan.from;
    first = calendarDate(from);
    last = calendarDate(to);
    label = from === to ? dayText(from) : `${dayText(from)} – ${dayText(to)}`;
  } else {
    const period = plan.period || day.slice(0, 7);
    ({ first, last } = periodDates(period));
    label = dayText(period);
  }
  const groups = await db.payment.groupBy({
    by: ["method"],
    where: {
      paidAt: { gte: first, lte: last },
      reversedAt: null,
      ...(plan.method ? { method: plan.method } : {}),
    },
    _sum: { amount: true },
    _count: { _all: true },
  });
  const zero = new Prisma.Decimal(0);
  const sum = (method) =>
    groups
      .filter((row) => !method || row.method === method)
      .reduce((value, row) => value.plus(row._sum.amount ?? 0), zero)
      .toFixed(2);
  const count = groups.reduce((value, row) => value + row._count._all, 0);
  const names = english
    ? { CASH: "cash", BANK: "bank" }
    : { CASH: "para të gatshme", BANK: "bankë" };
  const split = plan.method
    ? ` (${names[plan.method]})`
    : `: ${sum("CASH")} € ${names.CASH}, ${sum("BANK")} € ${names.BANK}`;
  return {
    reply: english
      ? `${label}: received ${sum()} € across ${count} ${count === 1 ? "payment" : "payments"}${split}. Reversed payments are excluded.`
      : `${label}: kemi marrë ${sum()} € nga ${count} ${count === 1 ? "pagesë" : "pagesa"}${split}. Pagesat e anuluara janë përjashtuar.`,
    students: [],
  };
}

async function lastPayment(db, plan, english) {
  if (!plan.search)
    return {
      reply: english
        ? "Which student's payment are you looking for?"
        : "Për cilin nxënës e kërkoni pagesën?",
      students: [],
    };
  const found = (
    await db.student.findMany({
      select: { id: true, firstName: true, lastName: true },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }, { id: "asc" }],
    })
  ).filter((row) => matches(`${row.firstName} ${row.lastName}`, plan.search));
  if (!found.length)
    return {
      reply: english
        ? `No student named "${plan.search}" was found.`
        : `Nuk u gjet asnjë nxënës me emrin "${plan.search}".`,
      students: [],
    };
  const rows = await Promise.all(
    found.slice(0, LIMIT).map(async (student) => {
      const payment = await db.payment.findFirst({
        where: { studentId: student.id, reversedAt: null },
        orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
        select: { amount: true, method: true, paidAt: true },
      });
      const method =
        payment?.method === "CASH"
          ? english
            ? "cash"
            : "para të gatshme"
          : english
            ? "bank"
            : "bankë";
      return {
        id: student.id,
        name: `${student.firstName} ${student.lastName}`,
        detail: payment
          ? `${dayText(payment.paidAt)} · ${payment.amount.toFixed(2)} € · ${method}`
          : english
            ? "No payments yet"
            : "Ende pa asnjë pagesë",
      };
    }),
  );
  return {
    reply:
      (english ? "Last payment:" : "Pagesa e fundit:") +
      shown(found.length, english),
    students: rows,
  };
}

async function freeGroups(db, plan, english) {
  const groups = await db.group.findMany({
    where: { status: "ACTIVE" },
    select: {
      id: true,
      name: true,
      days: true,
      startTime: true,
      capacity: true,
      course: { select: { name: true } },
      _count: { select: { enrollments: { where: activeEnrollment() } } },
    },
  });
  const days = english
    ? ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    : ["", "Hën", "Mar", "Mër", "Enj", "Pre", "Sht", "Die"];
  const rows = groups
    .map((row) => ({ ...row, free: row.capacity - row._count.enrollments }))
    .filter(
      (row) =>
        row.free > 0 && matches(`${row.course.name} ${row.name}`, plan.search),
    )
    .sort((a, b) => b.free - a.free || a.name.localeCompare(b.name));
  const free = rows.reduce((sum, row) => sum + row.free, 0);
  return {
    reply: rows.length
      ? (english
          ? `${rows.length} ${rows.length === 1 ? "group has" : "groups have"} ${free} free places in total.`
          : `${rows.length} ${rows.length === 1 ? "grup ka" : "grupe kanë"} gjithsej ${free} vende të lira.`) +
        shown(rows.length, english)
      : english
        ? "No active group with free places was found."
        : "Nuk u gjet asnjë grup aktiv me vende të lira.",
    students: [],
    groups: rows.slice(0, LIMIT).map((row) => ({
      id: row.id,
      name: row.name,
      detail: [
        row.course.name,
        `${row.days.map((day) => days[day]).join(", ")} ${row.startTime}`,
        english
          ? `${row.free} free of ${row.capacity}`
          : `${row.free} të lira nga ${row.capacity}`,
      ].join(" · "),
    })),
  };
}

async function absences(db, plan, english) {
  // Pa muaj të kërkuar merret muaji i fundit me mungesa të importuara.
  const period =
    plan.period ??
    (
      await db.monthlyAttendance.findFirst({
        where: { period: { lte: today().slice(0, 7) } },
        orderBy: { period: "desc" },
        select: { period: true },
      })
    )?.period;
  const records = period
    ? await db.monthlyAttendance.findMany({
        where: { period },
        select: {
          totalLessons: true,
          absences: true,
          excusedAbsences: true,
          course: { select: { name: true } },
          student: { select: { id: true, firstName: true, lastName: true } },
        },
      })
    : [];
  if (!records.length)
    return {
      reply: english
        ? `No attendance has been imported${period ? ` for ${dayText(period)}` : ""}.`
        : `Nuk ka mungesa të importuara${period ? ` për ${dayText(period)}` : ""}.`,
      students: [],
    };
  const rows = records
    .map((row) => ({
      ...row,
      name: `${row.student.firstName} ${row.student.lastName}`,
    }))
    .filter((row) => row.absences > 0 && matches(row.name, plan.search))
    .sort(
      (a, b) =>
        b.absences - a.absences ||
        b.absences / b.totalLessons - a.absences / a.totalLessons ||
        a.name.localeCompare(b.name),
    );
  return {
    reply: rows.length
      ? (english
          ? `Most absences in ${dayText(period)}:`
          : `Më së shumti mungesa në ${dayText(period)}:`) +
        shown(rows.length, english)
      : english
        ? `No absences found in ${dayText(period)}.`
        : `Nuk u gjetën mungesa në ${dayText(period)}.`,
    students: rows.slice(0, LIMIT).map((row) => ({
      id: row.student.id,
      name: row.name,
      detail: [
        row.course.name,
        english
          ? `absent ${row.absences} of ${row.totalLessons} lessons`
          : `mungoi ${row.absences} nga ${row.totalLessons} orë`,
        row.excusedAbsences > 0 &&
          (english
            ? `${row.excusedAbsences} excused`
            : `${row.excusedAbsences} me arsye`),
      ]
        .filter(Boolean)
        .join(" · "),
    })),
  };
}

// Vetëm e përgatit formularin; pagesën e konfirmon përdoruesi.
async function preparePayment(db, plan, english) {
  if (!plan.search)
    return {
      reply: english ? "Which student paid?" : "Cili nxënës pagoi?",
      students: [],
    };
  const rows = await openDebts(db, { search: plan.search });
  if (!rows.length)
    return {
      reply: english
        ? `No open debt was found for "${plan.search}", so there is nothing to pay.`
        : `Nuk u gjet asnjë borxh i hapur për "${plan.search}", prandaj s'ka çka paguhet.`,
      students: [],
    };
  const amount = plan.amount
    ? new Prisma.Decimal(plan.amount).toFixed(2)
    : null;
  const paidAt = plan.from && plan.from <= today() ? plan.from : null;
  const more =
    rows.length === 1 && amount && new Prisma.Decimal(amount).gt(rows[0].amount)
      ? english
        ? ` Note: the debt is ${rows[0].amount} €, less than ${amount} €.`
        : ` Kujdes: borxhi është ${rows[0].amount} €, më pak se ${amount} €.`
      : "";
  return {
    reply:
      (rows.length === 1
        ? english
          ? "The payment is ready. Open it, check it and confirm. Nothing has been recorded yet."
          : "Pagesa është gati. Hapeni, kontrollojeni dhe konfirmojeni. Ende s'është regjistruar asgjë."
        : english
          ? "Several students match. Choose the right one; nothing has been recorded yet."
          : "U gjetën disa nxënës. Zgjidhni të duhurin; ende s'është regjistruar asgjë.") +
      more +
      shown(rows.length, english),
    students: rows.slice(0, LIMIT).map((row) => ({
      ...debtRow(row, english),
      payment: { amount, method: plan.method ?? null, paidAt },
    })),
  };
}

module.exports = {
  debts,
  payments_summary: paymentsSummary,
  last_payment: lastPayment,
  free_groups: freeGroups,
  absences,
  prepare_payment: preparePayment,
};
