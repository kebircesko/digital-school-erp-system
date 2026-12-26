// Kontrolle integrimi: bllokimi i llogarisë, 2FA, ndërrimi i fjalëkalimit,
// audit me detaje, notat, orari dhe njoftimet me email.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import password from "../apps/api/dist/auth/password.js";
import totp from "../apps/api/dist/auth/totp.js";

async function sessionFor(db, email) {
  const user = await db.user.findUnique({ where: { email } });
  const token = randomBytes(32).toString("hex");
  await db.session.create({
    data: {
      tokenHash: password.hashToken(token),
      userId: user.id,
      expiresAt: new Date(Date.now() + 3600000),
    },
  });
  return { user, token };
}

export async function securityGradesChecks({ request, db, smtp }) {
  // Sesione të freskëta: kontrollet e mëparshme (rikthimi i backup-it) i fshijnë sesionet.
  const admin = (await sessionFor(db, "admin@test.invalid")).token;
  const finance = (await sessionFor(db, "finance@test.invalid")).token;
  let checks = 0;
  const ok = () => checks++;

  // --- Bllokimi pas 5 tentimeve (4 të regjistruara + 1 tani)
  const lockedEmail = "locked@test.invalid";
  const lockedPassword = randomBytes(16).toString("hex");
  await db.user.create({
    data: {
      email: lockedEmail,
      name: "Test Locked",
      role: "FINANCE",
      passwordHash: password.hashPassword(lockedPassword),
      failedLogins: 4,
    },
  });
  await request(
    "/auth/login",
    "POST",
    { email: lockedEmail, password: "gabim-gabim" },
    undefined,
    401,
  );
  const locked = await db.user.findUnique({ where: { email: lockedEmail } });
  assert.ok(locked.lockedUntil > new Date(), "llogaria duhet të bllokohet");
  assert.ok(
    await db.auditLog.findFirst({
      where: { userId: locked.id, action: "LOGIN_LOCKED" },
    }),
  );
  ok();

  // --- Limiti i kyçjes llogaritet për email+IP: një email i sulmuar
  // nuk bllokon kyçjen e kolegëve nga e njëjta IP.
  const throttledEmail = "throttled@test.invalid";
  await db.user.create({
    data: {
      email: throttledEmail,
      name: "Test Throttle",
      role: "FINANCE",
      passwordHash: password.hashPassword(randomBytes(16).toString("hex")),
    },
  });
  for (let i = 0; i < 10; i++)
    await request(
      "/auth/login",
      "POST",
      { email: throttledEmail, password: "gabim-gabim" },
      undefined,
      401,
    );
  await request(
    "/auth/login",
    "POST",
    { email: throttledEmail, password: "gabim-gabim" },
    undefined,
    429,
  );
  ok();

  // --- 2FA: setup -> enable -> login kërkon kod
  const twoEmail = "twofactor@test.invalid";
  const twoPassword = randomBytes(16).toString("hex");
  await db.user.create({
    data: {
      email: twoEmail,
      name: "Test 2FA",
      role: "FINANCE",
      passwordHash: password.hashPassword(twoPassword),
    },
  });
  const two = await sessionFor(db, twoEmail);
  const setup = await request(
    "/auth/2fa/setup",
    "POST",
    undefined,
    two.token,
    201,
  );
  assert.match(setup.uri, /^otpauth:\/\/totp\//);
  await request(
    "/auth/2fa/enable",
    "POST",
    {
      code: String(
        (Number(totp.codeAt(setup.secret, Math.floor(Date.now() / 30000))) +
          500000) %
          1000000,
      ).padStart(6, "0"),
    },
    two.token,
    400,
  );
  await request(
    "/auth/2fa/enable",
    "POST",
    { code: totp.codeAt(setup.secret, Math.floor(Date.now() / 30000)) },
    two.token,
    201,
  );
  const challenge = await request(
    "/auth/login",
    "POST",
    { email: twoEmail, password: twoPassword },
    undefined,
    201,
  );
  assert.equal(challenge.twoFactorRequired, true);
  assert.equal(challenge.token, undefined);
  const loginCode = totp.codeAt(
    setup.secret,
    Math.floor(Date.now() / 30000) + 1,
  );
  const full = await request(
    "/auth/login",
    "POST",
    { email: twoEmail, password: twoPassword, code: loginCode },
    undefined,
    201,
  );
  assert.equal(full.user.twoFactorEnabled, true);
  // I njëjti kod nuk pranohet dy herë (replay).
  await request(
    "/auth/login",
    "POST",
    { email: twoEmail, password: twoPassword, code: loginCode },
    undefined,
    401,
  );
  // Sekreti ruhet i enkriptuar në databazë.
  const stored = await db.user.findUnique({ where: { email: twoEmail } });
  assert.match(stored.totpSecret, /^enc1:/);
  assert.ok(!stored.totpSecret.includes(setup.secret));
  ok();

  // --- Ndërrimi i fjalëkalimit (pa login të ri: verifikim në DB)
  await request(
    "/auth/password",
    "POST",
    { currentPassword: "gabim", newPassword: "fjalekalim-i-ri-12" },
    two.token,
    400,
  );
  await request(
    "/auth/password",
    "POST",
    { currentPassword: twoPassword, newPassword: "shkurt" },
    two.token,
    400,
  );
  await request(
    "/auth/password",
    "POST",
    { currentPassword: twoPassword, newPassword: "fjalekalim-i-ri-12" },
    two.token,
    201,
  );
  const changed = await db.user.findUnique({ where: { email: twoEmail } });
  assert.ok(
    password.verifyPassword("fjalekalim-i-ri-12", changed.passwordHash),
  );
  // Sesioni nga login-i me 2FA u mbyll, ky sesion mbetet.
  await request("/auth/me", "GET", undefined, full.token, 401);
  await request("/auth/me", "GET", undefined, two.token, 200);
  ok();

  // --- Admin rivendos 2FA dhe zhbllokon
  await request(
    `/users/${changed.id}`,
    "PATCH",
    {
      name: changed.name,
      email: changed.email,
      role: changed.role,
      active: true,
      resetTwoFactor: true,
    },
    admin,
    200,
  );
  const reset = await db.user.findUnique({ where: { id: changed.id } });
  assert.equal(reset.totpEnabled, false);
  assert.equal(reset.totpSecret, null);
  const audit = await db.auditLog.findFirst({
    where: { action: "USER_UPDATE", entityId: changed.id },
    orderBy: { createdAt: "desc" },
  });
  assert.equal(audit.details.twoFactorReset, true);
  ok();

  // --- Notat dhe orari
  const instructor = await sessionFor(db, "instructor@test.invalid");
  const other = await db.user.create({
    data: {
      email: "instructor2@test.invalid",
      name: "Test Instruktor 2",
      role: "INSTRUCTOR",
      passwordHash: password.hashPassword(randomBytes(16).toString("hex")),
    },
  });
  const course = await db.course.create({
    data: { name: "Kurs Notash", monthlyPrice: "20", durationMonths: 6 },
  });
  const group = await db.group.create({
    data: {
      name: "Grupi Notash",
      courseId: course.id,
      instructorId: instructor.user.id,
      days: [1, 3],
      startTime: "16:00",
      durationMinutes: 90,
      capacity: 10,
    },
  });
  const foreign = await db.group.create({
    data: {
      name: "Grupi i Huaj",
      courseId: course.id,
      instructorId: other.id,
      days: [2],
      startTime: "10:00",
      durationMinutes: 60,
      capacity: 10,
    },
  });
  const student = await db.student.create({
    data: {
      firstName: "Arta",
      lastName: "Notat",
      birthDate: new Date("2012-05-05T00:00:00Z"),
      parentName: "Prindi Notat",
      parentPhone: "+38344111222",
      parentEmail: "prindi@test.invalid",
    },
  });
  const outsider = await db.student.create({
    data: {
      firstName: "Jashte",
      lastName: "Grupit",
      birthDate: new Date("2012-05-05T00:00:00Z"),
      parentName: "Prindi",
      parentPhone: "+38344111333",
    },
  });
  await db.enrollment.create({
    data: {
      studentId: student.id,
      groupId: group.id,
      courseId: course.id,
      startDate: new Date("2026-01-01T00:00:00Z"),
      monthlyPrice: "20",
    },
  });
  const roster = await request(
    `/grades/roster?groupId=${group.id}`,
    "GET",
    undefined,
    instructor.token,
  );
  assert.deepEqual(
    roster.map((s) => s.id),
    [student.id],
  );
  await request(
    `/grades/roster?groupId=${foreign.id}`,
    "GET",
    undefined,
    instructor.token,
    403,
  );
  const gradeBody = {
    groupId: group.id,
    title: "Testi 1",
    date: "2026-12-01",
    maxScore: "100",
    entries: [{ studentId: student.id, score: "87.5" }],
  };
  await request("/grades", "POST", gradeBody, finance, 403);
  await request(
    "/grades",
    "POST",
    { ...gradeBody, entries: [{ studentId: student.id, score: "101" }] },
    instructor.token,
    400,
  );
  await request(
    "/grades",
    "POST",
    { ...gradeBody, entries: [{ studentId: outsider.id, score: "50" }] },
    instructor.token,
    400,
  );
  await request("/grades", "POST", gradeBody, instructor.token, 201);
  const grades = await request(
    `/grades?studentId=${student.id}`,
    "GET",
    undefined,
    finance,
  );
  assert.equal(grades.length, 1);
  assert.equal(grades[0].score, "87.5");
  const schedule = await request(
    "/grades/schedule",
    "GET",
    undefined,
    instructor.token,
  );
  assert.ok(schedule.some((g) => g.id === group.id));
  assert.ok(!schedule.some((g) => g.id === foreign.id));
  assert.equal(schedule.find((g) => g.id === group.id)._count.enrollments, 1);
  await request(`/grades/${grades[0].id}`, "DELETE", undefined, admin, 200);
  ok();

  // --- Njoftimet: dërgim real përmes SMTP te serveri provues lokal
  const status = await request(
    "/notifications/status",
    "GET",
    undefined,
    admin,
  );
  assert.equal(status.configured, true);
  await request(
    "/notifications",
    "POST",
    { studentId: student.id, type: "INVOICES" },
    finance,
    400,
  );
  await db.monthlyAttendance.create({
    data: {
      studentId: student.id,
      courseId: course.id,
      period: "2026-11",
      totalLessons: 8,
      absences: 2,
      excusedAbsences: 1,
      sourceFile: "test.xlsx",
    },
  });
  const sent = await request(
    "/notifications",
    "POST",
    { studentId: student.id, type: "ATTENDANCE", period: "2026-11" },
    finance,
    201,
  );
  assert.equal(sent.status, "SENT");
  assert.equal(sent.recipient, "prindi@test.invalid");
  const mail = smtp.messages.at(-1);
  assert.deepEqual(mail.to, ["prindi@test.invalid"]);
  assert.match(mail.from, /erp@test\.invalid/);
  assert.match(mail.data, /Arta Notat/);
  assert.match(mail.data, /2026-11/);
  assert.match(mail.data, /Kurs Notash/);
  await request(
    "/notifications",
    "POST",
    { studentId: outsider.id, type: "ATTENDANCE", period: "2026-11" },
    finance,
    400,
  );
  const history = await request(
    `/notifications?studentId=${student.id}`,
    "GET",
    undefined,
    finance,
  );
  assert.equal(history.length, 1);
  await request("/notifications/unpaid", "POST", {}, finance, 403);
  const batch = await request("/notifications/unpaid", "POST", {}, admin, 201);
  assert.equal(typeof batch.sent, "number");
  ok();

  // Kujtesat automatike: cilësimet vetëm nga admini; fatura e vonuar kujtohet
  // një herë dhe ekzekutimi i dytë nuk e dërgon sërish.
  const initial = await request(
    "/notifications/reminders",
    "GET",
    undefined,
    finance,
  );
  assert.equal(initial.settings.enabled, false);
  assert.equal(initial.emailConfigured, true);
  const reminderSettings = {
    enabled: true,
    daysBefore: 3,
    repeatDays: 7,
    maxOverdue: 3,
  };
  await request(
    "/notifications/reminders",
    "PATCH",
    reminderSettings,
    finance,
    403,
  );
  await request(
    "/notifications/reminders",
    "PATCH",
    { ...reminderSettings, repeatDays: 0 },
    admin,
    400,
  );
  await request(
    "/notifications/reminders",
    "PATCH",
    reminderSettings,
    admin,
    200,
  );
  await request("/notifications/reminders/run", "POST", {}, finance, 403);
  // Të dhënat dhe vula e faturës: vetëm administratori, vula vetëm PNG.
  const invoiceDetails = {
    fiscalNumber: "000000000",
    businessNumber: "000000000",
    vatNumber: "",
    email: "shkolla@test.invalid",
    phone: "000",
    address: "Prizren",
    bankAccount: "Banka 000",
    issuer: "Financa Test",
    stamp: "",
  };
  await request("/invoice-details", "GET", undefined, finance, 403);
  await request("/invoice-details", "PUT", invoiceDetails, finance, 403);
  await request(
    "/invoice-details",
    "PUT",
    { ...invoiceDetails, stamp: "bm90IGFuIGltYWdl" },
    admin,
    400,
  );
  await request("/invoice-details", "PUT", invoiceDetails, admin, 200);
  const open = await db.invoice.findFirst({
    where: { status: { in: ["UNPAID", "PARTIAL"] } },
    orderBy: { number: "asc" },
  });
  assert.ok(open, "an open invoice exists to remind");
  await db.student.update({
    where: { id: open.studentId },
    data: { parentEmail: "kujtesa@test.invalid" },
  });
  const yesterday = new Date();
  yesterday.setUTCHours(0, 0, 0, 0);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  await db.invoice.update({
    where: { id: open.id },
    data: {
      dueDate: yesterday,
      overdueReminders: 0,
      lastReminderAt: null,
      remindedUpcomingAt: null,
    },
  });
  const before = smtp.messages.length;
  const run = await request(
    "/notifications/reminders/run",
    "POST",
    {},
    admin,
    201,
  );
  assert.ok(run.sent >= 1, "overdue reminder sent");
  assert.equal(run.trigger, "MANUAL");
  const reminderMail = smtp.messages
    .slice(before)
    .find((message) => message.to.includes("kujtesa@test.invalid"));
  assert.ok(reminderMail, "reminder reached the SMTP server");
  assert.match(reminderMail.data, /ka kaluar/);
  assert.match(reminderMail.data, new RegExp(open.number));
  const marked = await db.invoice.findUnique({ where: { id: open.id } });
  assert.equal(marked.overdueReminders, 1);
  assert.ok(marked.lastReminderAt);
  const again = await request(
    "/notifications/reminders/run",
    "POST",
    {},
    admin,
    201,
  );
  assert.equal(
    smtp.messages
      .slice(before)
      .filter((message) => message.to.includes("kujtesa@test.invalid")).length,
    1,
    "second run does not resend the same reminder",
  );
  assert.equal(again.trigger, "MANUAL");
  const reminderStatus = await request(
    "/notifications/reminders",
    "GET",
    undefined,
    finance,
  );
  assert.equal(reminderStatus.settings.enabled, true);
  assert.equal(reminderStatus.lastRun.sent, again.sent);
  ok();

  return checks;
}
