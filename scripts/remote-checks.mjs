// Dy kompjuterë në të njëjtin server HTTPS, si në deploy: faqja dhe API-ja në një adresë.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { request as forward } from "node:http";
import { createServer } from "node:https";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const dist = fileURLToPath(new URL("../apps/desktop/dist", import.meta.url));
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

async function startProxy() {
  const dir = await mkdtemp(join(tmpdir(), "erp-tls-"));
  const [key, cert] = [join(dir, "key.pem"), join(dir, "cert.pem")];
  execFileSync(
    "openssl",
    `req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=localhost -keyout ${key} -out ${cert}`.split(
      " ",
    ),
    { stdio: "ignore" },
  );
  // E njëjta CSP si te Caddy, që prova të kapë edhe bllokimet e shfletuesit.
  const csp = (
    await readFile(new URL("../deploy/Caddyfile", import.meta.url), "utf8")
  ).match(/Content-Security-Policy "([^"]+)"/)[1];
  const server = createServer(
    { key: await readFile(key), cert: await readFile(cert) },
    async (req, res) => {
      const { pathname } = new URL(req.url, "https://localhost");
      if (pathname.startsWith("/api/")) {
        const upstream = forward(
          {
            host: "127.0.0.1",
            port: 3109,
            path: req.url,
            method: req.method,
            headers: {
              ...req.headers,
              "x-forwarded-for": req.socket.remoteAddress,
              "x-forwarded-proto": "https",
            },
          },
          (reply) => {
            res.writeHead(reply.statusCode, reply.headers);
            reply.pipe(res);
          },
        );
        upstream.on("error", () => res.writeHead(502).end());
        req.pipe(upstream);
        return;
      }
      const file = normalize(pathname === "/" ? "/index.html" : pathname);
      try {
        const body = await readFile(join(dist, file));
        res
          .writeHead(200, {
            "Content-Type": types[extname(file)] ?? "application/octet-stream",
            "Content-Security-Policy": csp,
          })
          .end(body);
      } catch {
        res.writeHead(404).end();
      }
    },
  );
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return {
    origin: `https://localhost:${server.address().port}`,
    close: async () => {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      await rm(dir, { recursive: true, force: true });
    },
  };
}

export async function remoteChecks({ request, admin, db, loginPassword }) {
  await request(
    "/users",
    "POST",
    {
      name: "Admini Dy",
      email: "admin2@test.invalid",
      role: "ADMIN",
      active: true,
      password: loginPassword,
    },
    admin,
    201,
  );
  const student = await db.student.create({
    data: {
      firstName: "Largët",
      lastName: "Prova",
      birthDate: new Date("2013-05-10"),
      parentName: "Prind",
      parentPhone: "000000777",
      address: "",
      notes: "",
    },
  });
  const instructor = await db.user.findFirst({ where: { role: "INSTRUCTOR" } });
  const course = await db.course.create({
    data: { name: "Kursi Largët", monthlyPrice: "40.00", durationMonths: 6 },
  });
  const group = await db.group.create({
    data: {
      name: "Grupi Largët",
      courseId: course.id,
      instructorId: instructor.id,
      days: [1],
      startTime: "10:00",
      durationMinutes: 60,
      capacity: 5,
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
      startDate: new Date("2026-09-01"),
      monthlyPrice: "40.00",
    },
  });
  const invoice = await db.invoice.create({
    data: {
      ...links,
      enrollmentId: enrollment.id,
      number: "TEST-REMOTE",
      period: "2026-09",
      issuedAt: new Date("2026-09-01"),
      dueDate: new Date("2026-09-10"),
      subtotal: "40.00",
      discount: "0.00",
      amount: "40.00",
      studentName: "Largët Prova",
      courseName: course.name,
      groupName: group.name,
    },
  });
  const proxy = await startProxy();
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    // Çdo kontekst është një kompjuter më vete: pa ruajtje të përbashkët.
    const open = async (email) => {
      const page = await (
        await browser.newContext({ ignoreHTTPSErrors: true })
      ).newPage();
      page.setDefaultTimeout(10000);
      const problems = [];
      page.on("pageerror", (error) => problems.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") problems.push(message.text());
      });
      await page.goto(proxy.origin);
      await page.getByLabel("Emaili", { exact: true }).fill(email);
      await page.getByLabel("Fjalëkalimi", { exact: true }).fill(loginPassword);
      await page.getByRole("button", { name: "Kyçu në platformë" }).click();
      await page.getByRole("heading", { name: /Mirë se erdhe/ }).waitFor();
      return { page, problems };
    };
    const pcs = await Promise.all([
      open("admin@test.invalid"),
      open("admin2@test.invalid"),
    ]);
    // Nxënësi i krijuar në server shihet nga të dy.
    for (const { page } of pcs) {
      await page
        .locator(".sidebar nav")
        .getByRole("button", { name: "Nxënësit", exact: true })
        .click();
      await page.getByText("Largët Prova").first().waitFor();
    }
    // Të dy paguajnë të njëjtën faturë në të njëjtin çast: pranohet vetëm një.
    // Kompjuteri i dytë rri te Pagesat dhe nuk bën rifreskim.
    const watcher = pcs[1].page;
    await watcher
      .locator(".sidebar nav")
      .getByRole("button", { name: "Faturat", exact: true })
      .click();
    await watcher.getByRole("button", { name: "3. Pagesat" }).click();
    await watcher.getByRole("heading", { name: "Pagesat" }).waitFor();
    assert.equal(
      await watcher.locator("main").getByText("Largët Prova").count(),
      0,
    );
    const statuses = await Promise.all(
      pcs.map(({ page }) =>
        page.evaluate(
          async ({ body }) => {
            const { token } = JSON.parse(sessionStorage.getItem("erp-session"));
            const response = await fetch("/api/payments", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify(body),
            });
            return response.status;
          },
          {
            body: {
              studentId: invoice.studentId,
              amount: "40.00",
              method: "CASH",
              paidAt: new Date().toISOString().slice(0, 10),
              notes: "",
              idempotencyKey: randomUUID(),
              allocations: [{ invoiceId: invoice.id, amount: "40.00" }],
            },
          },
        ),
      ),
    );
    assert.equal(
      statuses.filter((status) => status === 201).length,
      1,
      `Pagesa e dyfishtë: ${statuses}`,
    );
    await watcher
      .locator("main")
      .getByText("Largët Prova")
      .first()
      .waitFor({ timeout: 12000 });
    for (const { problems } of pcs)
      assert.deepEqual(
        problems.filter((text) => !/status of 4\d\d/.test(text)),
        [],
      );
    // Dalja në njërin kompjuter nuk e nxjerr tjetrin.
    await request("/auth/me", "GET", undefined, admin);
  } finally {
    await browser.close();
    await proxy.close();
  }
  return 6;
}
