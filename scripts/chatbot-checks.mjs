// Përgjigjet e asistentit nga PostgreSQL-i i vërtetë; Groq zëvendësohet me plane të gatshme.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import chatbot from "../apps/api/dist/chatbot/chatbot.js";
import finance from "../apps/api/dist/common/finance.js";

export async function chatbotChecks({ db }) {
  const day = finance.today();
  const user = await db.user.findFirst({ where: { role: "ADMIN" } });
  const course = await db.course.create({
    data: { name: "Kursi Asistent", monthlyPrice: "40.00", durationMonths: 6 },
  });
  const group = await db.group.create({
    data: {
      name: "Grupi Asistent",
      courseId: course.id,
      instructorId: user.id,
      days: [1, 3],
      startTime: "10:00",
      durationMinutes: 60,
      capacity: 5,
    },
  });
  const add = async (firstName, periods) => {
    const student = await db.student.create({
      data: {
        firstName,
        lastName: "Asistenti",
        birthDate: new Date("2013-05-10"),
        parentName: "Prind",
        parentPhone: "044111222",
      },
    });
    const links = {
      studentId: student.id,
      courseId: course.id,
      groupId: group.id,
    };
    const enrollment = await db.enrollment.create({
      data: {
        ...links,
        startDate: new Date("2020-01-01"),
        monthlyPrice: "40.00",
      },
    });
    for (const period of periods)
      await db.invoice.create({
        data: {
          ...links,
          enrollmentId: enrollment.id,
          number: `TEST-${randomUUID()}`,
          period,
          issuedAt: new Date(`${period}-01`),
          dueDate: new Date(`${period}-10`),
          subtotal: "40.00",
          discount: "0.00",
          amount: "40.00",
          studentName: `${firstName} Asistenti`,
          courseName: course.name,
          groupName: group.name,
        },
      });
    return student;
  };
  const cesk = await add("Çesk", ["2020-01", "2020-02", "2020-03"]);
  const blin = await add("Blin", ["2020-02"]);
  await db.payment.createMany({
    data: [
      ["2020-02-03", "15.50", "CASH", null],
      ["2020-02-04", "4.50", "BANK", null],
      ["2020-02-05", "99.00", "CASH", new Date()],
    ].map(([paidAt, amount, method, reversedAt]) => ({
      number: `TEST-${randomUUID()}`,
      studentId: blin.id,
      userId: user.id,
      amount,
      method,
      paidAt: new Date(paidAt),
      reversedAt,
      idempotencyKey: randomUUID(),
    })),
  });
  await db.monthlyAttendance.createMany({
    data: [
      [cesk.id, 5],
      [blin.id, 2],
    ].map(([studentId, absences]) => ({
      studentId,
      courseId: course.id,
      period: "2020-02",
      totalLessons: 8,
      absences,
      sourceFile: "test",
    })),
  });

  const controller = new chatbot.ChatbotController(db);
  const realFetch = globalThis.fetch;
  const key = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "test-key";
  const ask = (plan) => {
    globalThis.fetch = async () => ({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: JSON.stringify(plan) } }],
      }),
    });
    return controller.chat(
      { messages: [{ role: "user", content: "Pyetje" }] },
      { user: { role: "ADMIN" }, headers: {} },
    );
  };
  const before = await db.payment.count();
  let checks = 0;
  try {
    // Pa shkronja shqipe dhe me radhë tjetër të emrit.
    const debt = await ask({ action: "debts", search: "asistenti cesk" });
    assert.equal(debt.students.length, 1);
    assert.equal(debt.students[0].id, cesk.id);
    assert.equal(debt.students[0].debt.amount, "120.00");
    assert.equal(debt.students[0].debt.invoices.length, 3);
    checks++;
    const all = await ask({ action: "debts", search: "Asistenti" });
    assert.deepEqual(
      all.students.map((row) => row.id),
      [cesk.id, blin.id],
    );
    assert.match(all.reply, /160\.00 €/);
    const over = await ask({
      action: "debts",
      search: "Asistenti",
      minAmount: 40,
    });
    assert.deepEqual(
      over.students.map((row) => row.id),
      [cesk.id],
    );
    const month = await ask({
      action: "debts",
      search: "Asistenti",
      period: "2020-02",
      overdueOnly: true,
    });
    assert.match(month.reply, /80\.00 €/);
    checks += 3;
    const range = {
      action: "payments_summary",
      from: "2020-02-03",
      to: "2020-02-05",
    };
    assert.match(
      (await ask(range)).reply,
      /20\.00 € nga 2 pagesa: 15\.50 € para të gatshme, 4\.50 € bankë/,
    );
    assert.match(
      (await ask({ ...range, method: "BANK" })).reply,
      /4\.50 € nga 1 pagesë \(bankë\)/,
    );
    const last = await ask({ action: "last_payment", search: "Asistenti" });
    assert.match(
      last.students.find((row) => row.id === blin.id).detail,
      /04\.02\.2020 · 4\.50 € · bankë/,
    );
    assert.match(
      last.students.find((row) => row.id === cesk.id).detail,
      /pa asnjë pagesë/,
    );
    checks += 3;
    const free = await ask({ action: "free_groups", search: "asistent" });
    assert.match(free.groups[0].detail, /Hën, Mër 10:00 · 3 të lira nga 5/);
    const absent = await ask({ action: "absences", period: "2020-02" });
    assert.equal(absent.students[0].id, cesk.id);
    assert.match(absent.students[0].detail, /mungoi 5 nga 8 orë/);
    checks += 2;
    const ready = await ask({
      action: "prepare_payment",
      search: "Çesk Asistenti",
      amount: 60,
      method: "BANK",
      from: day,
    });
    assert.deepEqual(ready.students[0].payment, {
      amount: "60.00",
      method: "BANK",
      paidAt: day,
    });
    assert.match(
      (
        await ask({
          action: "prepare_payment",
          search: "Blin Asistenti",
          amount: 50,
        })
      ).reply,
      /borxhi është 40\.00 €/,
    );
    assert.equal(await db.payment.count(), before);
    checks += 3;
  } finally {
    globalThis.fetch = realFetch;
    if (key === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = key;
  }
  return checks;
}
