import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import {
  arrearsPlan,
  seedArrears,
  inspectArrears,
} from "./seed-arrears-demo.mjs";
import { chromium, _electron } from "playwright";

export async function billingChecks({
  request,
  admin,
  finance,
  instructor,
  db,
  base,
  loginPassword,
}) {
  // The preceding role tests deliberately rotate the finance account's password.
  await request(
    "/users",
    "POST",
    {
      name: "Financa Faturimi",
      email: "billing-finance@test.invalid",
      role: "FINANCE",
      active: true,
      password: loginPassword,
    },
    admin,
    201,
  );
  finance = (
    await request(
      "/auth/login",
      "POST",
      { email: "billing-finance@test.invalid", password: loginPassword },
      undefined,
      201,
    )
  ).token;
  instructor = (
    await request(
      "/auth/login",
      "POST",
      { email: "instructor@test.invalid", password: loginPassword },
      undefined,
      201,
    )
  ).token;
  let checks = 0;
  const check = (value, label) => {
    assert(value, label);
    checks++;
  };
  const now = new Date();
  const period = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Tirane" })
    .format(now)
    .slice(0, 7);
  const previous = new Date(`${period}-01T00:00:00Z`);
  previous.setUTCMonth(previous.getUTCMonth() - 1);
  const oldPeriod = previous.toISOString().slice(0, 7);
  const student = await request(
    "/students",
    "POST",
    {
      firstName: "Afati",
      lastName: "Prova",
      birthDate: "2013-05-10",
      parentName: "Prind Prova",
      parentPhone: "000000321",
      address: "",
      notes: "",
      status: "ACTIVE",
    },
    admin,
    201,
  );
  const course = await request(
    "/courses",
    "POST",
    {
      name: "Kurs Afati",
      monthlyPrice: "80.00",
      description: "",
      durationMonths: 12,
      status: "ACTIVE",
    },
    admin,
    201,
  );
  const teacher = await db.user.findUnique({
    where: { email: "instructor@test.invalid" },
  });
  const group = await request(
    "/groups",
    "POST",
    {
      name: "Grupi Afati",
      courseId: course.id,
      instructorId: teacher.id,
      days: [1, 3],
      startTime: "16:00",
      durationMinutes: 90,
      capacity: 15,
      status: "ACTIVE",
    },
    admin,
    201,
  );
  const day = Math.min(
    29,
    new Date(
      previous.getUTCFullYear(),
      previous.getUTCMonth() + 1,
      0,
    ).getDate(),
  );
  await request(
    "/enrollments",
    "POST",
    {
      studentId: student.id,
      groupId: group.id,
      startDate: `${oldPeriod}-${String(day).padStart(2, "0")}`,
      monthlyPrice: "80.00",
      discount: "0.00",
      offer: "",
    },
    admin,
    201,
  );
  const invoices = [];
  for (const month of [oldPeriod, period]) {
    const pending = await request(
      `/invoice-review/pending?studentId=${student.id}&period=${month}`,
      "GET",
      undefined,
      admin,
    );
    const row = pending.items.find((row) => row.studentId === student.id);
    const following = new Date(`${month}-01T00:00:00Z`);
    following.setUTCMonth(following.getUTCMonth() + 1);
    const maxDay = new Date(
      Date.UTC(following.getUTCFullYear(), following.getUTCMonth() + 1, 0),
    ).getUTCDate();
    check(
      row.dueDate ===
        `${following.toISOString().slice(0, 7)}-${String(Math.min(day, maxDay)).padStart(2, "0")}`,
      "Next payment follows the enrollment anniversary one month later",
    );
    invoices.push(
      await request(
        "/invoice-review/approve",
        "POST",
        {
          period: month,
          enrollmentId: row.enrollmentId,
          amount: row.suggestedAmount,
          notes: "",
          reviewToken: row.reviewToken,
        },
        admin,
        201,
      ),
    );
  }
  const [older, newer] = invoices;
  const payment = (allocations, key = randomUUID()) => ({
    studentId: student.id,
    amount:
      allocations.reduce(
        (sum, row) => sum + Math.round(Number(row.amount) * 100),
        0,
      ) /
        100 +
      ".00",
    method: "CASH",
    paidAt: `${period}-01`,
    notes: "",
    idempotencyKey: key,
    allocations,
  });
  await request(
    "/payments",
    "POST",
    payment([{ invoiceId: newer.id, amount: "10.00" }]),
    finance,
    409,
  );
  checks++;
  await request(
    "/payments",
    "POST",
    payment([{ invoiceId: older.id, amount: "30.00" }]),
    finance,
    201,
  );
  await request(
    "/payments",
    "POST",
    payment([{ invoiceId: newer.id, amount: "10.00" }]),
    finance,
    409,
  );
  checks++;
  const combined = payment([
    { invoiceId: newer.id, amount: "20.00" },
    { invoiceId: older.id, amount: "50.00" },
  ]);
  const paid = await request("/payments", "POST", combined, finance, 201);
  const replay = await request("/payments", "POST", combined, finance, 201);
  check(replay.id === paid.id, "Ordered combined payment remains idempotent");
  await request(
    "/payments",
    "POST",
    payment([{ invoiceId: newer.id, amount: "60.00" }]),
    finance,
    201,
  );
  const changed = await db.invoice.findUnique({ where: { id: newer.id } });
  check(
    changed.status === "PAID",
    "New month can be paid after prior month settles",
  );
  await request(
    `/payments/${paid.id}/reverse`,
    "POST",
    { reason: "Provë e rihapjes së borxhit" },
    admin,
    201,
  );
  await request(
    "/payments",
    "POST",
    payment([{ invoiceId: newer.id, amount: "20.00" }]),
    finance,
    409,
  );
  checks++;
  // Existing deadlines only change through an explicit administrator action.
  await db.invoice.update({
    where: { id: newer.id },
    data: { dueDate: new Date(`${period}-15`) },
  });
  const before = await request(
    `/invoices/${newer.id}`,
    "GET",
    undefined,
    admin,
  );
  check(
    before.canUpdateDeadline && before.registrationDueDate.slice(-2) !== "15",
    "Old invoices expose a registration-based correction",
  );
  await request(
    `/invoices/${newer.id}/registration-deadline`,
    "POST",
    undefined,
    finance,
    403,
  );
  checks++;
  await request(
    `/invoices/${newer.id}/registration-deadline`,
    "POST",
    undefined,
    admin,
    201,
  );
  const after = await request(`/invoices/${newer.id}`, "GET", undefined, admin);
  check(
    after.dueDate.slice(0, 10) === after.registrationDueDate &&
      after.amount === before.amount &&
      after.paidAmount === before.paidAmount,
    "Deadline correction leaves money unchanged",
  );
  check(
    (await db.auditLog.count({
      where: { entityId: newer.id, action: "INVOICE_DEADLINE_UPDATE" },
    })) === 1,
    "Deadline correction is audited",
  );
  await request(`/invoices/${newer.id}`, "GET", undefined, instructor, 403);
  checks++;

  const demoPlan = arrearsPlan(period);
  check(
    (await seedArrears(db, demoPlan)).created,
    "Ten arrears demo students are created atomically",
  );
  const demoReport = await inspectArrears(db, demoPlan);
  check(
    demoReport.count === 10 &&
      demoReport.students.filter(
        (row) => row.unpaidMonths.length === 3 && row.debt === "120.00",
      ).length === 5 &&
      demoReport.students.filter(
        (row) => row.unpaidMonths.length === 5 && row.debt === "200.00",
      ).length === 5,
    "Five three-month and five five-month debts are complete",
  );
  const debtList = (query = "") =>
    request(`/reports/debts${query}`, "GET", undefined, admin);
  const [allDebts, late, soon] = await Promise.all([
    debtList(),
    debtList("?status=OVERDUE"),
    debtList("?status=UPCOMING"),
  ]);
  const euros = (value) => Math.round(Number(value) * 100);
  check(
    euros(allDebts.total) === euros(late.total) + euros(soon.total) &&
      allDebts.overdue === late.total &&
      soon.overdue === "0.00" &&
      late.items.length > 0,
    "Overdue and not-yet-due debts add up to the total debt",
  );
  check(
    allDebts.items.every(
      (row) =>
        euros(row.amount) ===
          row.invoices.reduce((sum, item) => sum + euros(item.balance), 0) &&
        row.oldestDue === row.invoices.map((item) => item.dueDate).sort()[0] &&
        typeof row.parentPhone === "string",
    ),
    "Each debt row matches its invoices, oldest deadline and parent contact",
  );
  const debtor = allDebts.items[0];
  const found = await debtList(
    `?search=${encodeURIComponent(
      debtor.studentName
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toUpperCase(),
    )}`,
  );
  check(
    found.items.some((row) => row.studentId === debtor.studentId),
    "Debt search ignores case and ë/ç",
  );
  const enrollmentTotals = await Promise.all(
    ["", "?status=ACTIVE", "?status=ENDED"].map((query) =>
      request(`/enrollments${query}`, "GET", undefined, admin),
    ),
  );
  check(
    enrollmentTotals[1].total > 0 &&
      enrollmentTotals[1].total + enrollmentTotals[2].total <=
        enrollmentTotals[0].total &&
      enrollmentTotals[2].items.every(
        (row) =>
          row.endDate &&
          row.endDate.slice(0, 10) <= new Date().toISOString().slice(0, 10),
      ),
    "Enrollments can be filtered by active and ended",
  );
  const demoInvoice = await db.invoice.findFirst({
    where: { studentId: demoPlan.students[0].id },
    orderBy: { period: "asc" },
  });
  await request(
    "/payments",
    "POST",
    {
      studentId: demoPlan.students[0].id,
      idempotencyKey: randomUUID(),
      amount: "10.00",
      method: "CASH",
      paidAt: `${period}-01`,
      notes: "Provë e të dhënave demo",
      allocations: [{ invoiceId: demoInvoice.id, amount: "10.00" }],
    },
    finance,
    201,
  );
  check(
    !(await seedArrears(db, demoPlan)).created,
    "Re-running demo fixture creates no duplicates",
  );
  check(
    (
      await db.invoice.findUnique({ where: { id: demoInvoice.id } })
    ).paidAmount.toFixed(2) === "10.00",
    "Re-running demo fixture preserves test payments",
  );
  const listOf = (path) => request(path, "GET", undefined, finance);
  const received = await db.payment.findMany({
    where: {
      reversedAt: null,
      paidAt: { gte: new Date(`${period}-01T00:00:00Z`) },
    },
  });
  const sumOf = (rows) =>
    rows.reduce((sum, row) => sum + Number(row.amount), 0).toFixed(2);
  const bankList = await listOf(`/payments?period=${period}&method=BANK`);
  check(
    bankList.items.every((row) => row.method === "BANK") &&
      bankList.totals.all === sumOf(received) &&
      bankList.totals.cash ===
        sumOf(received.filter((row) => row.method === "CASH")),
    "Payment totals cover the month and exclude cancelled payments",
  );
  check(
    (await listOf("/payments?period=2001-01")).total === 0,
    "Payment list filters by payment month",
  );
  const unpaidList = await listOf(
    "/invoices?status=UNPAID&sort=period:asc&limit=200",
  );
  check(
    unpaidList.statusCounts.PARTIAL ===
      (await db.invoice.count({ where: { status: "PARTIAL" } })) &&
      unpaidList.items.every(
        (row, i, rows) => !i || rows[i - 1].period <= row.period,
      ),
    "Status counts ignore the selected status and invoices sort by month",
  );
  const noteFor = unpaidList.items[0].id;
  const sendNote = (note, status) =>
    request(`/invoices/${noteFor}/note`, "PATCH", { note }, finance, status);
  await sendNote("  Çmimi 25 €:\n\n\nzbritje për vëlla  ", 200);
  const noted = await request(`/invoices/${noteFor}`, "GET", undefined, admin);
  await sendNote("x".repeat(501), 400);
  await sendNote("", 200);
  check(
    noted.note === "Çmimi 25 €:\nzbritje për vëlla" &&
      (await request(`/invoices/${noteFor}`, "GET", undefined, admin)).note ===
        "" &&
      (await db.auditLog.count({
        where: { entityId: noteFor, action: "INVOICE_NOTE_UPDATE" },
      })) === 2,
    "Optional invoice note can be written, limited, cleared and is audited",
  );
  const owedList = await listOf(
    "/invoices?status=OWED&sort=studentName:asc&limit=200",
  );
  check(
    owedList.total ===
      (await db.invoice.count({
        where: { status: { in: ["UNPAID", "PARTIAL"] } },
      })) &&
      owedList.items.every((row, i, rows) => {
        const first = rows.find((other) => other.studentId === row.studentId);
        return row.period > first.period
          ? row.payFirst?.period === first.period
          : row.payFirst === null;
      }),
    "Owed months come oldest first and later ones name the month to pay first",
  );
  const months = owedList.items.map((row) => row.period).sort();
  const [from, to] = [months[0], months.at(-1)];
  const inRange = await listOf(
    `/invoices?status=OWED&periodFrom=${from}&periodTo=${to}&limit=200`,
  );
  const justFirst = await listOf(
    `/invoices?status=OWED&periodFrom=${from}&periodTo=${from}&limit=200`,
  );
  check(
    inRange.total === owedList.total &&
      inRange.totalBalance === owedList.totalBalance &&
      justFirst.total === months.filter((month) => month === from).length &&
      (await listOf("/invoices?periodTo=2001-01")).total === 0,
    "Invoice list and debt total follow the chosen month range",
  );
  const paidList = await listOf(
    "/invoices?status=PAID&sort=lastPaidAt:desc&limit=200",
  );
  const newestPayment = await db.payment.findFirst({
    where: {
      reversedAt: null,
      allocations: { some: { invoice: { status: "PAID" } } },
    },
    orderBy: { createdAt: "desc" },
    include: { allocations: true },
  });
  check(
    newestPayment.allocations.some(
      (row) => row.invoiceId === paidList.items[0].id,
    ),
    "The most recently paid invoice comes first",
  );
  // Zbritja për 1 muaj: muaji i parë me zbritje, i dyti me çmim të plotë.
  const offerGroup = await db.group.findFirstOrThrow({
    where: {
      status: "ACTIVE",
      course: { status: "ACTIVE" },
      capacity: { gt: 10 },
    },
  });
  const nextGroup = await db.group.create({
    data: {
      name: "Zbritja B",
      courseId: offerGroup.courseId,
      instructorId: offerGroup.instructorId,
      days: [1],
      startTime: "10:00",
      durationMinutes: 60,
      capacity: 5,
    },
  });
  const winner = await db.student.create({
    data: {
      firstName: "Zbritje",
      lastName: "Fituese",
      birthDate: new Date("2012-01-01"),
      parentName: "Prind",
      parentPhone: "044777666",
    },
  });
  const offerBody = {
    studentId: winner.id,
    groupId: offerGroup.id,
    startDate: `${oldPeriod}-01`,
    monthlyPrice: "40.00",
    discount: "15.00",
    offer: "Fitues",
  };
  for (const discountMonths of [0, 61, 1.5])
    await request(
      "/enrollments",
      "POST",
      { ...offerBody, discountMonths },
      admin,
      400,
    );
  const offered = await request(
    "/enrollments",
    "POST",
    { ...offerBody, discountMonths: 1 },
    admin,
    201,
  );
  const amountFor = async (month) =>
    (
      await listOf(`/invoice-review/pending?period=${month}&search=Fituese`)
    ).items.map((row) => row.suggestedAmount);
  check(
    offered.discountUntil === oldPeriod &&
      (await amountFor(oldPeriod))[0] === "25.00" &&
      (await amountFor(period))[0] === "40.00",
    "A one-month discount ends and the next invoice uses the full price",
  );
  const moved = await request(
    `/enrollments/${offered.id}/transfer`,
    "POST",
    {
      groupId: nextGroup.id,
      startDate: `${period}-01`,
      version: offered.version,
    },
    admin,
    201,
  );
  check(
    moved.discountUntil === oldPeriod &&
      (await amountFor(period))[0] === "40.00",
    "Changing group does not restart the discount",
  );
  await db.enrollment.delete({ where: { id: moved.id } });
  await db.enrollment.delete({ where: { id: offered.id } });
  const forever = await request("/enrollments", "POST", offerBody, admin, 201);
  check(
    forever.discountUntil === null && (await amountFor(period))[0] === "25.00",
    "Without a duration the discount applies every month",
  );
  const discountBody = {
    discount: "10.00",
    discountMonths: 2,
    offer: "Vendim i ri",
    version: forever.version,
  };
  const path = `/enrollments/${forever.id}/discount`;
  await request(path, "PATCH", discountBody, instructor, 403);
  await request(
    path,
    "PATCH",
    { ...discountBody, discount: "41.00" },
    admin,
    400,
  );
  const draftOf = (month, amount) =>
    db.invoicePriceDraft.create({
      data: {
        enrollmentId: forever.id,
        period: month,
        amount,
        notes: "",
        updatedById: teacher.id,
      },
    });
  await draftOf(oldPeriod, "33.00");
  await draftOf(period, "25.00");
  const edited = await request(path, "PATCH", discountBody, finance);
  const lastMonth = new Date(`${period}-01T00:00:00Z`);
  lastMonth.setUTCMonth(lastMonth.getUTCMonth() + 1);
  check(
    edited.discountUntil === lastMonth.toISOString().slice(0, 7) &&
      (await amountFor(period))[0] === "30.00" &&
      (await amountFor(oldPeriod))[0] === "33.00",
    "An existing student's discount changes; a price set by the admin stays",
  );
  await request(path, "PATCH", discountBody, admin, 409);
  check(
    (await listOf("/enrollments?search=Fituese")).items[0].lastInvoiced ===
      null &&
      !(
        "discountUntil" in
        ((await request("/enrollments", "GET", undefined, instructor))
          .items[0] ?? {})
      ),
    "Enrollment list tells the last invoiced month and hides discounts from instructors",
  );
  await db.invoicePriceDraft.deleteMany({
    where: { enrollmentId: forever.id },
  });
  await db.enrollment.delete({ where: { id: forever.id } });
  await db.student.delete({ where: { id: winner.id } });
  await db.group.delete({ where: { id: nextGroup.id } });
  const following = new Date(`${period}-01T00:00:00Z`);
  following.setUTCMonth(following.getUTCMonth() + 1);
  const upcoming = await listOf(
    `/invoice-review/pending?period=${following.toISOString().slice(0, 7)}&search=${encodeURIComponent("  AFÁTI ")}`,
  );
  check(
    upcoming.waiting.unpaid > 0 &&
      upcoming.items.every((row) => row.studentName === "Afati Prova"),
    "Next month reports students waiting for the previous month",
  );

  const port = "5189",
    url = `http://127.0.0.1:${port}`;
  const vite = spawn(
    process.execPath,
    [
      "node_modules/vite/bin/vite.js",
      "apps/desktop",
      "--host",
      "127.0.0.1",
      "--port",
      port,
      "--strictPort",
    ],
    {
      env: { ...process.env, VITE_API_URL: base },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let viteLogs = "";
  vite.stderr.on("data", (data) => (viteLogs += data));
  let browser, desktop;
  await mkdir("output/billing-preview", { recursive: true });
  try {
    for (let i = 0; i < 100; i++) {
      try {
        await fetch(url);
        break;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
      if (vite.exitCode !== null) throw new Error(viteLogs);
    }
    browser = await chromium.launch({
      channel: "chrome",
      headless: true,
      args: ["--no-sandbox"],
    });
    const page = await browser.newPage({
      viewport: { width: 1440, height: 1000 },
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.setDefaultTimeout(20000);
    await page.addInitScript(() => {
      window.__printed = 0;
      window.print = () => {
        window.__printed++;
      };
    });
    await page.goto(url);
    await page.getByLabel("Emaili", { exact: true }).fill("admin@test.invalid");
    await page.getByLabel("Fjalëkalimi", { exact: true }).fill(loginPassword);
    await page.getByRole("button", { name: "Kyçu në platformë" }).click();
    await page.getByRole("heading", { name: /Mirë se erdhe/ }).waitFor();
    await page
      .getByRole("button", { name: "Veprim i ri", exact: true })
      .click();
    await page
      .locator("#quick-create-actions")
      .getByRole("button", { name: "Regjistro pagesë", exact: true })
      .click();
    const paymentDialog = page.getByRole("dialog");
    await paymentDialog
      .getByLabel("Kërko: Nxënësi", { exact: true })
      .fill("Afati Prova");
    await paymentDialog
      .getByRole("option", { name: /Afati Prova/ })
      .first()
      .click();
    await paymentDialog.locator(".allocation-row").nth(1).waitFor();
    const oldCheck = paymentDialog
      .locator(".allocation-row")
      .first()
      .getByRole("checkbox");
    const newCheck = paymentDialog
      .locator(".allocation-row")
      .nth(1)
      .getByRole("checkbox");
    check(
      (await oldCheck.isChecked()) && !(await newCheck.isChecked()),
      "Payment search selects only the oldest month by default",
    );
    await paymentDialog
      .getByLabel("Shuma për " + older.number, { exact: true })
      .fill("20.00");
    check(
      await newCheck.isDisabled(),
      "Partial old-month allocation leaves newer month blocked",
    );
    await paymentDialog
      .getByLabel("Shuma për " + older.number, { exact: true })
      .fill("50.00");
    check(
      !(await newCheck.isDisabled()),
      "Fully covering old debt enables the optional newer month",
    );
    await paymentDialog
      .getByRole("button", { name: "Anulo", exact: true })
      .click();
    await page.keyboard.press("Control+k");
    await page
      .getByRole("dialog", { name: "Kërko kudo" })
      .getByLabel("Kërko kudo")
      .fill("Afati");
    await page
      .getByRole("option", { name: /Afati Prova/ })
      .first()
      .click();
    const profile = page.getByRole("dialog", { name: "Profili · Afati Prova" });
    await profile.getByRole("region", { name: "Muajt e papaguar" }).waitFor();
    const rows = profile.locator(".outstanding-month");
    check((await rows.count()) === 2, "Profile lists both unpaid months");
    check(
      await rows.nth(1).getByRole("button").isDisabled(),
      "Newer month is blocked in profile",
    );
    await rows
      .first()
      .getByRole("button", { name: "Paguaj këtë muaj", exact: true })
      .click();
    const invoice = page.getByRole("dialog", { name: "Fatura", exact: true });
    await invoice.getByLabel("Shuma e pagesës EUR").waitFor();
    check(
      (await invoice.getByLabel("Shuma e pagesës EUR").inputValue()) ===
        "50.00",
      "Oldest month balance is proposed",
    );
    let downloads = 0;
    page.on("download", () => downloads++);
    await invoice
      .getByRole("button", { name: "Shiko PDF", exact: true })
      .click();
    const pdf = page.getByRole("dialog", { name: "Pamja PDF", exact: true });
    await pdf.locator("canvas").waitFor();
    await pdf.getByRole("button", { name: "Printo", exact: true }).waitFor();
    await page.waitForFunction(
      () => !document.querySelector(".pdf-preview-toolbar button")?.disabled,
    );
    check(downloads === 0, "Preview does not force a download");
    await page.screenshot({
      path: "output/billing-preview/pdf-preview.png",
      fullPage: true,
    });
    await pdf.getByRole("button", { name: "Printo", exact: true }).click();
    await page.waitForFunction(() => window.__printed === 1);
    check(
      (await page.evaluate(() => window.__printed)) === 1,
      "Preview offers explicit print",
    );
    await page.emulateMedia({ media: "print" });
    await page.screenshot({
      path: "output/billing-preview/print-layout.png",
      fullPage: true,
    });
    await page.emulateMedia({ media: "screen" });
    const downloadPromise = page.waitForEvent("download");
    await pdf.getByRole("button", { name: "Ruaj PDF", exact: true }).click();
    const file = await downloadPromise;
    check(
      (await readFile(await file.path())).subarray(0, 5).toString() === "%PDF-",
      "Save preserves original PDF bytes",
    );
    await page.keyboard.press("Escape");
    await pdf.waitFor({ state: "hidden" });
    check(
      (await invoice.count()) === 1,
      "Escape closes only PDF, preserving the underlying invoice",
    );
    const paymentsBeforeSave = await db.payment.count({
      where: { studentId: student.id },
    });
    let releasePayment;
    const paymentGate = new Promise((resolve) => {
      releasePayment = resolve;
    });
    const holdPayment = async (route) => {
      if (route.request().method() === "POST") await paymentGate;
      await route.continue();
    };
    await page.route("**/api/payments", holdPayment);
    try {
      const savingRequest = page.waitForRequest(
        (req) => req.url().endsWith("/api/payments") && req.method() === "POST",
      );
      await invoice
        .getByRole("button", { name: "Konfirmo pagesën", exact: true })
        .click();
      await savingRequest;
      await page.waitForFunction(
        () =>
          document.querySelector(".invoice-dialog-actions button.primary")
            ?.disabled,
      );
      await page.keyboard.press("Escape");
      check(
        (await invoice.count()) === 1 &&
          (await invoice
            .getByRole("button", { name: "Mbyll faturën", exact: true })
            .isDisabled()),
        "Escape waits while a payment is being saved",
      );
      releasePayment();
      await invoice.getByText(/Pagesa u ruajt/).waitFor();
      check(
        (await db.payment.count({ where: { studentId: student.id } })) ===
          paymentsBeforeSave + 1,
        "Escape during saving does not duplicate or lose the payment",
      );
    } finally {
      releasePayment();
      await page.unroute("**/api/payments", holdPayment);
    }
    await invoice
      .locator(".outstanding-month")
      .getByRole("button", { name: "Paguaj këtë muaj", exact: true })
      .click();
    await invoice.getByLabel("Shuma e pagesës EUR").waitFor();
    check(
      (await invoice.getByLabel("Shuma e pagesës EUR").inputValue()) ===
        "20.00",
      "UI unlocks newer month after older payment",
    );
    await page.keyboard.press("Escape");
    await invoice.waitFor({ state: "hidden" });
    await profile.waitFor();
    check(
      (await profile.count()) === 1,
      "Escape from invoice returns to student profile",
    );
    await profile
      .getByRole("button", { name: "Ndrysho të dhënat", exact: true })
      .click();
    const editDialog = page.getByRole("dialog");
    await editDialog.getByLabel("Emri", { exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await profile.waitFor();
    check(
      (await profile.count()) === 1,
      "Escape cancels editing and returns to profile",
    );
    await page.keyboard.press("Escape");
    await profile.waitFor({ state: "hidden" });
    check(
      (await page.getByRole("dialog").count()) === 0,
      "Escape closes profile without closing the app",
    );
    await page
      .getByRole("button", { name: "Veprim i ri", exact: true })
      .click();
    await page
      .locator("#quick-create-actions")
      .getByRole("button", { name: "Regjistro faturën", exact: true })
      .click();
    const newInvoice = page.getByRole("dialog", {
      name: "Regjistro faturën",
      exact: true,
    });
    await newInvoice
      .getByLabel("Kërko: Nxënësi", { exact: true })
      .fill("Afati");
    await newInvoice
      .getByRole("option", { name: /Afati Prova/ })
      .first()
      .waitFor();
    await page.keyboard.press("Escape");
    check(
      (await newInvoice.count()) === 1 &&
        (await newInvoice.getByRole("listbox").count()) === 0,
      "Escape dismisses student suggestions before the invoice form",
    );
    await page.keyboard.press("Escape");
    await newInvoice.waitFor({ state: "hidden" });
    check(
      (await page.getByRole("dialog").count()) === 0,
      "Second Escape closes invoice creation",
    );
    await page
      .getByRole("button", { name: "Veprim i ri", exact: true })
      .click();
    await page
      .locator("#quick-create-actions")
      .getByRole("button", { name: "Regjistro pagesë", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "Regjistro pagesë", exact: true })
      .waitFor();
    await page.keyboard.press("Escape");
    check(
      (await page.getByRole("dialog").count()) === 0,
      "Escape closes payment creation",
    );
    await page
      .locator("nav")
      .getByRole("button", { name: "Nxënësit", exact: true })
      .click();
    await page.getByLabel("Kërko nxënës", { exact: true }).fill("Afati");
    const studentRow = page
      .locator("tbody tr")
      .filter({ hasText: "Afati Prova" });
    await studentRow
      .getByRole("button", { name: "Veprime për Afati Prova" })
      .click();
    await studentRow
      .getByRole("button", { name: "Fshi nxënësin", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "Fshi nxënësin?", exact: true })
      .waitFor();
    await page.keyboard.press("Escape");
    check(
      (await page.getByRole("dialog").count()) === 0 &&
        Boolean(await db.student.findUnique({ where: { id: student.id } })),
      "Escape cancels deletion without changing records",
    );
    async function openPage(name) {
      const button = page
        .locator("nav")
        .getByRole("button", { name, exact: true });
      if (!(await button.isVisible())) {
        const closed = page.locator(
          '.nav-section-title[aria-expanded="false"]',
        );
        while (await closed.count()) await closed.first().click();
      }
      await button.click();
    }
    await openPage("Nxënësit");
    await page.getByLabel("Kërko nxënës", { exact: true }).fill("Afati");
    await page
      .locator("tbody tr")
      .filter({ hasText: "Afati Prova" })
      .getByRole("button", { name: /^Profili/ })
      .click();
    const openMenu = (row) =>
      row.getByRole("button", { name: /^Veprime për/ }).click();
    const history = page.getByRole("dialog");
    await history.getByRole("button", { name: /^Regjistrimet/ }).click();
    await history
      .getByRole("button", { name: /^Përfundo regjistrimin/ })
      .click();
    await page
      .getByRole("heading", { name: "Përfundo regjistrimin", exact: true })
      .waitFor();
    await page.keyboard.press("Escape");
    check(
      (await db.enrollment.findFirst({ where: { studentId: student.id } }))
        .status === "ACTIVE",
      "Escape cancels enrollment completion",
    );
    // Ndërrimi i nivelit: krejt historiku kalon, shumat mbeten njësoj.
    const moneyOf = async () =>
      (
        await db.invoice.findMany({
          where: { studentId: student.id },
          orderBy: { number: "asc" },
        })
      ).map((row) => `${row.number} ${row.amount} ${row.paidAmount}`);
    const before = await moneyOf();
    await history
      .getByRole("button", { name: "Ndërro nivelin", exact: true })
      .click();
    const levelDialog = page.getByRole("dialog", { name: "Ndërro nivelin" });
    await levelDialog
      .getByLabel("Niveli", { exact: true })
      .selectOption({ label: "Programim 15–18 vjeç" });
    await levelDialog.getByRole("button", { name: "Ruaj" }).click();
    await page.getByText("Niveli u ndryshua.").waitFor();
    const level = await db.course.findFirst({
      where: { name: "Programim 15–18 vjeç" },
    });
    const elsewhere = {
      where: { studentId: student.id, courseId: { not: level.id } },
    };
    check(
      (await db.invoice.count(elsewhere)) === 0 &&
        (await db.enrollment.count(elsewhere)) === 0 &&
        (await db.monthlyAttendance.count(elsewhere)) === 0 &&
        JSON.stringify(await moneyOf()) === JSON.stringify(before),
      "Changing the level moves the whole history and keeps the money",
    );
    await page.keyboard.press("Escape");
    // Borxhet: më i vjetri paguhet i pari, pastaj muaji tjetër, pastaj fatura që mungon.
    const levelGroup = await db.group.findFirst({
      where: { courseId: level.id },
    });
    const debtor = await db.student.create({
      data: {
        firstName: "Borxhli",
        lastName: "Radhitës",
        birthDate: new Date("2010-01-01"),
        parentName: "Prind",
        parentPhone: "044000111",
      },
    });
    const thisMonth = new Date();
    const monthsAgo = (count) =>
      new Date(
        Date.UTC(
          thisMonth.getUTCFullYear(),
          thisMonth.getUTCMonth() - count,
          1,
        ),
      );
    const debtorEnrollment = await db.enrollment.create({
      data: {
        studentId: debtor.id,
        courseId: level.id,
        groupId: levelGroup.id,
        startDate: monthsAgo(2),
        monthlyPrice: 40,
      },
    });
    for (const count of [2, 1])
      await db.invoice.create({
        data: {
          number: `BORXH-${count}`,
          studentId: debtor.id,
          courseId: level.id,
          groupId: levelGroup.id,
          enrollmentId: debtorEnrollment.id,
          studentName: "Borxhli Radhitës",
          courseName: level.name,
          groupName: levelGroup.name,
          period: monthsAgo(count).toISOString().slice(0, 7),
          issuedAt: monthsAgo(count),
          dueDate: monthsAgo(count - 1),
          subtotal: 40,
          discount: 0,
          amount: 40,
        },
      });
    await openPage("Borxhet");
    await page.getByLabel("Kërko nxënës me borxh").fill("Borxhli");
    const debtRow = page
      .locator(".debt-list tbody tr")
      .filter({ hasText: "Borxhli Radhitës" });
    await debtRow.getByRole("button", { name: "1 muaj pa faturë" }).waitFor();
    await debtRow.getByRole("button", { name: "Paguaj", exact: true }).click();
    await page.getByRole("heading", { name: "Fatura BORXH-2" }).waitFor();
    // Zgjedhja e disa muajve është pranë pagesës.
    await page
      .getByRole("button", { name: "Paguaj disa muaj bashkë" })
      .last()
      .click();
    await page.locator(".payment-editor .allocation-row").nth(1).waitFor();
    check(
      (await page.locator(".payment-editor .allocation-row").count()) === 2,
      "Pay opens the choice of several months in one click",
    );
    await page.getByRole("button", { name: "Anulo", exact: true }).click();
    await page.getByRole("button", { name: "Konfirmo pagesën" }).click();
    await page.getByRole("button", { name: /^Paguaj muajin tjetër/ }).click();
    await page.getByRole("heading", { name: "Fatura BORXH-1" }).waitFor();
    await page.keyboard.press("Escape");
    const debtorPaid = await db.invoice.findMany({
      where: { studentId: debtor.id },
      orderBy: { period: "asc" },
    });
    check(
      debtorPaid.map((row) => row.status).join() === "PAID,UNPAID",
      "Debts pays the oldest month and offers the next one",
    );
    // Pagesa e disa muajve: fatura shtypet menjëherë nga e njëjta dritare.
    await debtRow.getByRole("button", { name: /^Veprime për/ }).click();
    await debtRow
      .getByRole("button", { name: "Paguaj disa muaj bashkë" })
      .click();
    await page.getByRole("button", { name: "Regjistro pagesën" }).click();
    const paidDialog = page.getByRole("dialog", { name: "Pagesa u ruajt." });
    const pdfRequest = page.waitForResponse((response) =>
      response.url().endsWith("/pdf"),
    );
    await paidDialog
      .getByRole("button", { name: "Shiko PDF për BORXH-1" })
      .click();
    check(
      (await pdfRequest).ok() &&
        (await paidDialog
          .getByRole("button", { name: "Printo faturën BORXH-1" })
          .count()) === 1,
      "A saved payment offers its invoice for printing",
    );
    await page.keyboard.press("Escape");
    await paidDialog.getByRole("button", { name: "Mbyll" }).last().click();
    await db.invoice.updateMany({
      where: { number: "BORXH-1" },
      data: { paidAmount: 0, status: "UNPAID" },
    });
    await page.evaluate(() =>
      window.dispatchEvent(new Event("billing-updated")),
    );
    await debtRow.getByRole("button", { name: "1 muaj pa faturë" }).click();
    await page
      .getByRole("dialog", { name: "Regjistro faturën" })
      .getByText("Borxhli Radhitës")
      .or(page.locator('[role="dialog"] input[value="Borxhli Radhitës"]'))
      .first()
      .waitFor();
    check(
      (await page.getByLabel("Muaji i faturës").inputValue()) ===
        monthsAgo(0).toISOString().slice(0, 7),
      "The missing month opens ready to be invoiced",
    );
    await page.keyboard.press("Escape");
    await openPage("Faturat");
    await page
      .getByLabel("Kërko faturë ose pagesë", { exact: true })
      .fill("DEMO-FAT");
    const cancellation = page
      .locator("tbody tr")
      .filter({ has: page.locator(".action-menu .menu-danger") })
      .first();
    await cancellation.waitFor();
    const number = (await cancellation.locator("td small").first().innerText())
      .split(" · ")[0]
      .trim();
    await openMenu(cancellation);
    await cancellation
      .getByRole("button", { name: "Anulo", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "Anulo " + number, exact: true })
      .waitFor();
    await page.keyboard.press("Escape");
    check(
      (await page.getByRole("dialog").count()) === 0 &&
        (await db.invoice.findUnique({ where: { number } })).status ===
          "UNPAID",
      "Escape cancels invoice cancellation without voiding the invoice",
    );
    check(errors.length === 0, errors.join("; "));

    if (process.env.BILLING_ELECTRON_TEST === "1") {
      const env = { ...process.env, ELECTRON_DEV: "0" };
      delete env.ELECTRON_RUN_AS_NODE;
      desktop = await _electron.launch({
        args: ["apps/desktop"],
        env,
        timeout: 30000,
      });
      const win = await desktop.firstWindow();
      const desktopErrors = [];
      win.on("pageerror", (error) => desktopErrors.push(error.message));
      win.setDefaultTimeout(25000);
      await win.evaluate(
        (base) => localStorage.setItem("erp-api-url", base),
        base,
      );
      await win.reload();
      await win
        .getByLabel("Emaili", { exact: true })
        .fill("admin@test.invalid");
      await win.getByLabel("Fjalëkalimi", { exact: true }).fill(loginPassword);
      await win.getByRole("button", { name: "Kyçu në platformë" }).click();
      await win.keyboard.press("Control+k");
      await win
        .getByRole("dialog", { name: "Kërko kudo" })
        .getByLabel("Kërko kudo")
        .fill("Afati");
      await win
        .getByRole("option", { name: /Afati Prova/ })
        .first()
        .click();
      await win
        .getByRole("dialog")
        .getByRole("button", {
          name: newer.number + " · " + period,
          exact: true,
        })
        .click();
      await win
        .getByRole("dialog", { name: "Fatura", exact: true })
        .getByRole("button", { name: "Shiko PDF", exact: true })
        .click();
      const nativePdf = win.getByRole("dialog", {
        name: "Pamja PDF",
        exact: true,
      });
      await nativePdf.locator("canvas").waitFor();
      await win.waitForFunction(
        () => !document.querySelector(".pdf-preview-toolbar button")?.disabled,
      );
      await win.screenshot({
        path: "output/billing-preview/electron-preview.png",
        fullPage: true,
      });
      await win.keyboard.press("Escape");
      await nativePdf.waitFor({ state: "hidden" });
      check(
        (await win
          .getByRole("dialog", { name: "Fatura", exact: true })
          .count()) === 1,
        "Desktop Escape closes PDF only",
      );
      await win.keyboard.press("Escape");
      await win
        .getByRole("dialog", { name: "Profili · Afati Prova", exact: true })
        .waitFor();
      await win.keyboard.press("Escape");
      check(
        (await win.getByRole("dialog").count()) === 0,
        "Desktop Escape closes invoice and profile one at a time",
      );
      check(desktopErrors.length === 0, desktopErrors.join("; "));
      checks++;
    }
  } finally {
    await desktop?.close();
    await browser?.close();
    vite.kill("SIGTERM");
  }
  console.log(
    `${checks} billing deadline, oldest-month, PDF preview/print/save checks passed.`,
  );
  return checks;
}
