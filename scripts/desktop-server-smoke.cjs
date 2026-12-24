const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const [resources, directory] = process.argv.slice(2);
const app = path.join(resources, "app.asar");
const { createConfig } = require(path.join(app, "electron/config.cjs"));
const { createServer, PORTS } = require(path.join(app, "electron/server.cjs"));
// Porte të tjera, që prova të punojë edhe kur programi është i hapur.
Object.assign(PORTS, { web: 47910, api: 47911, postgres: 47912 });
const admin = {
  name: "Prove",
  email: "prove@test.invalid",
  password: "fjalekalim-prove-1",
};
const running = [];
function open(folder, version) {
  const home = path.join(directory, folder);
  fs.mkdirSync(home, { recursive: true });
  const config = createConfig(home);
  const server = createServer({
    bundle: path.join(resources, "server"),
    dist: path.join(app, "dist"),
    directory: home,
    config,
    version,
  });
  running.push(server);
  return { config, server };
}
async function call(server, url, { token, body, status = 200 } = {}) {
  const reply = await fetch(server.apiUrl + url, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body && JSON.stringify(body),
  });
  const data = await reply.json();
  assert.equal(reply.status, status, `${url}: ${JSON.stringify(data)}`);
  return data;
}
const login = (server) =>
  call(server, "/auth/login", {
    body: { email: admin.email, password: admin.password },
    status: 201,
  });
const step = (text) => console.log(`${process.uptime().toFixed(1)}s ${text}`);

async function main() {
  const { config, server } = open("kryesori", "1.0.0");
  server.prepare();
  await server.start();
  await server.createAdmin(admin);
  await assert.rejects(server.createAdmin(admin));
  const { token } = await login(server);
  step("instalimi dhe kyçja");
  for (const lastName of ["Çelik", "Dona", "Cana"])
    await call(server, "/students", {
      token,
      status: 201,
      body: {
        firstName: "Ana",
        lastName,
        birthDate: "2015-01-01",
        parentName: "Prind",
        parentPhone: "044111222",
        status: "ACTIVE",
      },
    });
  const { items } = await call(server, "/students?sort=name", { token });
  step(`renditja: ${items.map((s) => s.lastName).join(", ")}`);
  const pdf = await fetch(`${server.apiUrl}/reports/debts.pdf`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(pdf.status, 200, "PDF-ja dështoi te programi i paketuar");
  assert.equal(
    Buffer.from(await pdf.arrayBuffer())
      .subarray(0, 5)
      .toString(),
    "%PDF-",
  );
  const page = await fetch(server.apiUrl.replace(/\/api$/, "/"));
  assert.match(await page.text(), /<div id="root">/);
  const backup = await call(server, "/backups", {
    token,
    body: {},
    status: 201,
  });
  await server.stop();
  await assert.rejects(fetch(`${server.apiUrl}/auth/me`));
  step("kopja rezervë dhe mbyllja");
  const updated = open("kryesori", "1.0.1");
  await updated.server.start();
  assert.ok(
    fs.existsSync(path.join(updated.server.data, "postgres-para-perditesimit")),
  );
  await updated.server.applySettings({ publicHost: "erp.test.invalid" });
  await login(updated.server);
  await updated.server.stop();
  step("përditësimi");
  const other = open("tjetri", "1.0.1");
  other.server.prepare(config.get().server.backupKey);
  await other.server.start();
  await other.server.restore(path.join(server.backups, backup.name));
  const restored = await login(other.server);
  const students = await call(other.server, "/students", {
    token: restored.token,
  });
  assert.equal(students.total, 3);
  await other.server.stop();
  step("rikthimi në kompjuter tjetër");
}
main()
  .then(() => process.exit(0))
  .catch(async (error) => {
    console.error(error);
    for (const server of running) {
      await server.stop().catch(() => {});
      for (const name of ["serveri.log", "postgres.log"]) {
        const log = path.join(server.data, name);
        if (fs.existsSync(log))
          console.error(name, fs.readFileSync(log, "utf8").slice(-3000));
      }
    }
    process.exit(1);
  });
