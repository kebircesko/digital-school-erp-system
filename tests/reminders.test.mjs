import { test } from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import reminders from "../apps/api/src/notifications/reminders.js";

const { reminderKind, reminderMessage, DEFAULTS } = reminders;
const day = (value) => new Date(`${value}T00:00:00.000Z`);
const settings = { ...DEFAULTS, enabled: true };
const invoice = (dueDate, extra = {}) => ({
  dueDate: day(dueDate),
  remindedUpcomingAt: null,
  overdueReminders: 0,
  lastReminderAt: null,
  ...extra,
});

test("upcoming reminder is sent once within the days before the due date", () => {
  const today = day("2026-12-10");
  assert.equal(
    reminderKind(invoice("2026-12-13"), today, settings),
    "UPCOMING",
  );
  assert.equal(
    reminderKind(invoice("2026-12-10"), today, settings),
    "UPCOMING",
  );
  assert.equal(reminderKind(invoice("2026-12-14"), today, settings), null);
  assert.equal(
    reminderKind(
      invoice("2026-12-12", { remindedUpcomingAt: day("2026-12-09") }),
      today,
      settings,
    ),
    null,
  );
  assert.equal(
    reminderKind(invoice("2026-12-12"), today, { ...settings, daysBefore: 0 }),
    null,
  );
});

test("overdue reminders repeat every N days up to the maximum", () => {
  const today = day("2026-12-20");
  assert.equal(reminderKind(invoice("2026-12-19"), today, settings), "OVERDUE");
  // Kujtesa para afatit nuk e shtyn kujtesën e parë pas afatit.
  assert.equal(
    reminderKind(
      invoice("2026-12-19", {
        lastReminderAt: new Date("2026-12-17T08:00:00Z"),
      }),
      today,
      settings,
    ),
    "OVERDUE",
  );
  const reminded = (lastReminderAt, overdueReminders = 1) =>
    invoice("2026-12-01", {
      overdueReminders,
      lastReminderAt: new Date(`${lastReminderAt}T08:00:00Z`),
    });
  assert.equal(reminderKind(reminded("2026-12-14"), today, settings), null);
  assert.equal(
    reminderKind(reminded("2026-12-13"), today, settings),
    "OVERDUE",
  );
  assert.equal(reminderKind(reminded("2026-12-01", 3), today, settings), null);
  assert.equal(
    reminderKind(invoice("2026-12-01"), today, { ...settings, maxOverdue: 0 }),
    null,
  );
});

test("reminder email lists open invoices with balance and total", () => {
  const student = {
    firstName: "Arta",
    lastName: "Testi",
    parentName: "Prindi",
  };
  const open = [
    {
      number: "FAT-1",
      courseName: "Anglisht",
      period: "2026-11",
      dueDate: day("2026-11-29"),
      amount: new Prisma.Decimal("50.00"),
      paidAmount: new Prisma.Decimal("20.00"),
    },
    {
      number: "FAT-2",
      courseName: "Anglisht",
      period: "2026-12",
      dueDate: day("2026-12-29"),
      amount: new Prisma.Decimal("50.00"),
      paidAmount: new Prisma.Decimal("0"),
    },
  ];
  const overdue = reminderMessage(student, open, "OVERDUE");
  assert.match(overdue.subject, /pagesë me vonesë për Arta Testi/);
  assert.match(overdue.text, /afati i pagesës për Arta Testi ka kaluar/);
  assert.match(overdue.text, /FAT-1 · Anglisht · 2026-11 · mbetja 30\.00 €/);
  assert.match(overdue.text, /Totali për pagesë: 80\.00 €/);
  const upcoming = reminderMessage(student, open.slice(1), "UPCOMING");
  assert.match(upcoming.subject, /kujtesë për pagesën e Arta Testi/);
  assert.match(upcoming.text, /po afrohet/);
});
