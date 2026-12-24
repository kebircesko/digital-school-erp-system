const { spawn, fork } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const { createWeb } = require("./web.cjs");

const PORTS = { web: 47800, api: 47801, postgres: 47802 };
const exe = (name) => (process.platform === "win32" ? `${name}.exe` : name);
const portOpen = (port) =>
  new Promise((resolve) => {
    const socket = net.connect({ port, host: "127.0.0.1", timeout: 2000 });
    const done = (open) => {
      socket.destroy();
      resolve(open);
    };
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
    socket.once("timeout", () => done(false));
  });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// Opsionet që admini mund t'i vendosë te cilësimet e serverit.
const OPTIONS = [
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_USER",
  "SMTP_PASS",
  "SMTP_FROM",
  "GROQ_API_KEY",
];

// Kompjuteri kryesor: PostgreSQL + API + faqja, pa asnjë instalim tjetër.
function createServer({ bundle, dist, directory, config, version, changed }) {
  const data = path.join(directory, "server");
  const database = path.join(data, "postgres");
  const backups = path.join(data, "backups");
  const logFile = path.join(data, "serveri.log");
  const api = path.join(bundle, "apps/api");
  let state = { status: "stopped", message: "", tunnel: "off" };
  let child, web, tunnel, tunnelTimer, stopping, starting, databaseStarted;

  const settings = () => config.get().server;
  const update = (patch) => {
    state = { ...state, ...patch };
    changed?.(state);
  };
  function log(text) {
    try {
      if (fs.statSync(logFile).size > 5 * 1024 * 1024)
        fs.renameSync(logFile, `${logFile}.1`);
    } catch {}
    fs.appendFileSync(logFile, text, { mode: 0o600 });
  }
  const environment = () => {
    const server = settings();
    const options = {};
    for (const key of OPTIONS)
      if (server.options?.[key]) options[key] = server.options[key];
    const inherited = { ...process.env };
    // Variabla të huaja (p.sh. NODE_OPTIONS ose DATABASE_URL) s'guxojnë ta prekin serverin.
    for (const key of ["NODE_OPTIONS", "NODE_PATH", ...OPTIONS])
      delete inherited[key];
    return {
      ...inherited,
      ...options,
      ELECTRON_RUN_AS_NODE: "1",
      NODE_ENV: "production",
      DATABASE_URL: `postgresql://erp:${server.databasePassword}@127.0.0.1:${PORTS.postgres}/erp`,
      HOST: "127.0.0.1",
      PORT: String(PORTS.api),
      TRUST_PROXY_HOPS: "1",
      CORS_ORIGINS: "app://erp",
      BACKUP_KEY: server.backupKey,
      BACKUP_DIR: backups,
      BACKUP_COPY_DIR: server.backupCopyDir ?? "",
      CHECKPOINT_DISABLE: "1",
      NO_COLOR: "1",
      PRISMA_HIDE_UPDATE_MESSAGE: "1",
    };
  };
  function run(command, args, options = {}) {
    return new Promise((resolve, reject) => {
      let output = "";
      const task = spawn(command, args, {
        cwd: data,
        windowsHide: true,
        ...options,
        // PostgreSQL-i i trashëgon tubat; pa "ignore" pg_ctl nuk do të mbaronte kurrë.
        stdio: options.quiet ? "ignore" : ["ignore", "pipe", "pipe"],
      });
      for (const stream of [task.stdout, task.stderr])
        stream?.on("data", (chunk) => (output = (output + chunk).slice(-4000)));
      task.on("error", reject);
      task.on("close", (code) => {
        if (output) log(output);
        if (code === 0) resolve(output);
        else
          reject(
            new Error(
              output.trim().split("\n").slice(-3).join(" ") ||
                `${path.basename(command)} dështoi (${code}).`,
            ),
          );
      });
    });
  }
  const node = (script, args = [], extra = {}) =>
    run(process.execPath, [script, ...args], {
      env: { ...environment(), ...extra },
    });
  const postgres = (args, options) =>
    run(path.join(bundle, "postgres/bin", exe("pg_ctl")), args, options);

  async function initialise() {
    if (fs.existsSync(path.join(database, "PG_VERSION"))) return;
    const secret = path.join(data, `.init-${randomBytes(6).toString("hex")}`);
    fs.writeFileSync(secret, settings().databasePassword, { mode: 0o600 });
    const base = [
      "-D",
      database,
      "-U",
      "erp",
      "-A",
      "scram-sha-256",
      `--pwfile=${secret}`,
      "-E",
      "UTF8",
      "--locale=C",
    ];
    try {
      const initdb = path.join(bundle, "postgres/bin", exe("initdb"));
      try {
        // Renditja shqipe (Ç pas C, Ë pas E) kur PostgreSQL-i ka ICU.
        await run(initdb, [
          ...base,
          "--locale-provider=icu",
          "--icu-locale=sq-AL",
        ]);
      } catch {
        fs.rmSync(database, { recursive: true, force: true });
        await run(initdb, [
          ...base,
          "--locale-provider=builtin",
          "--builtin-locale=C.UTF-8",
        ]);
      }
      fs.appendFileSync(
        path.join(database, "postgresql.conf"),
        `\nlisten_addresses = '127.0.0.1'\nport = ${PORTS.postgres}\nunix_socket_directories = ''\nmax_connections = 40\n`,
      );
    } catch (error) {
      fs.rmSync(database, { recursive: true, force: true });
      throw error;
    } finally {
      fs.rmSync(secret, { force: true });
    }
  }
  const stopPostgres = () =>
    postgres(["-D", database, "-m", "fast", "-w", "-t", "30", "stop"], {
      quiet: true,
    }).catch(() => {});
  async function startPostgres() {
    const pid = path.join(database, "postmaster.pid");
    if (fs.existsSync(pid)) {
      if (await portOpen(PORTS.postgres)) await stopPostgres();
      // Pas një fikjeje të papritur numri i procesit mund t'i takojë tjetërkujt;
      // vetëm një program (single-instance) e përdor këtë dosje.
      else fs.rmSync(pid, { force: true });
    }
    const server = settings();
    if (server.databaseVersion && server.databaseVersion !== version) {
      // Para ndryshimeve të databazës nga një version i ri ruhet një kopje e plotë.
      const copy = path.join(data, "postgres-para-perditesimit");
      fs.rmSync(copy, { recursive: true, force: true });
      fs.cpSync(database, copy, { recursive: true });
    }
    databaseStarted = true;
    await postgres(
      [
        "-D",
        database,
        "-l",
        path.join(data, "postgres.log"),
        "-w",
        "-t",
        "60",
        "start",
      ],
      { quiet: true },
    ).catch(() => {
      throw new Error(
        `Databaza nuk u nis. Shihni ${path.join(data, "postgres.log")}`,
      );
    });
    await node(path.join(bundle, "node_modules/prisma/build/index.js"), [
      "migrate",
      "deploy",
      "--schema",
      path.join(api, "prisma/schema.prisma"),
    ]);
    config.save({ server: { ...settings(), databaseVersion: version } });
  }
  async function startApi() {
    const task = fork(
      path.join(__dirname, "server-child.cjs"),
      [path.join(api, "src/main.js")],
      {
        cwd: data,
        env: environment(),
        execArgv: [],
        silent: true,
        windowsHide: true,
      },
    );
    child = task;
    let exited = false;
    for (const stream of [task.stdout, task.stderr])
      stream.on("data", (chunk) => log(String(chunk)));
    task.on("exit", () => {
      exited = true;
      if (child !== task) return;
      child = null;
      if (state.status !== "running" || stopping) return;
      update({ status: "starting", message: "Serveri po riniset…" });
      wait(2000)
        .then(() => !stopping && startApi())
        .then(() => !stopping && update({ status: "running", message: "" }))
        .catch((error) => update({ status: "error", message: error.message }));
    });
    for (let attempt = 0; attempt < 240; attempt++) {
      if (exited) throw new Error(`Serveri nuk u nis. Shihni ${logFile}`);
      try {
        const reply = await fetch(`http://127.0.0.1:${PORTS.api}/api/auth/me`, {
          signal: AbortSignal.timeout(2000),
        });
        if (reply.status === 401) return;
      } catch {}
      await wait(250);
    }
    throw new Error(`Serveri nuk u përgjigj. Shihni ${logFile}`);
  }
  function startTunnel() {
    clearTimeout(tunnelTimer);
    const { tunnelToken } = settings();
    if (!tunnelToken || stopping) return update({ tunnel: "off" });
    update({ tunnel: "connecting" });
    const task = spawn(
      path.join(bundle, "bin", exe("cloudflared")),
      ["tunnel", "--no-autoupdate", "run"],
      {
        cwd: data,
        // Token-i kalon si variabël, që të mos shihet në listën e proceseve.
        env: { ...process.env, TUNNEL_TOKEN: tunnelToken },
        stdio: ["ignore", "ignore", "pipe"],
        windowsHide: true,
      },
    );
    tunnel = task;
    task.stderr.on("data", (chunk) => {
      const text = String(chunk);
      log(text);
      if (tunnel === task && text.includes("Registered tunnel connection"))
        update({ tunnel: "connected" });
    });
    const retry = () => {
      if (tunnel !== task) return;
      tunnel = null;
      if (stopping) return;
      update({ tunnel: "error" });
      tunnelTimer = setTimeout(startTunnel, 15000);
    };
    task.on("error", retry);
    task.on("exit", retry);
  }
  function stopTunnel() {
    clearTimeout(tunnelTimer);
    const task = tunnel;
    tunnel = null;
    task?.kill();
  }
  function startWeb() {
    web = createWeb({
      dist,
      apiPort: PORTS.api,
      publicHost: () => settings().publicHost || null,
    });
    return new Promise((resolve, reject) => {
      web.once("error", (error) =>
        reject(
          error.code === "EADDRINUSE"
            ? new Error(
                `Porta ${PORTS.web} përdoret nga një program tjetër në këtë kompjuter.`,
              )
            : error,
        ),
      );
      web.listen(PORTS.web, "127.0.0.1", resolve);
    });
  }
  async function stopApi() {
    const task = child;
    child = null;
    if (!task || task.exitCode !== null) return;
    const done = new Promise((resolve) => task.once("exit", resolve));
    if (task.connected) task.send("stop");
    else task.kill();
    await Promise.race([done, wait(5000)]);
    if (task.exitCode === null) task.kill("SIGKILL");
  }

  const server = {
    ports: PORTS,
    options: OPTIONS,
    apiUrl: `http://127.0.0.1:${PORTS.web}/api`,
    data,
    backups,
    state: () => state,
    // Sekretet krijohen një herë; pa backupKey nuk hapen kopjet rezervë.
    prepare(backupKey) {
      fs.mkdirSync(data, { recursive: true, mode: 0o700 });
      if (settings()) return;
      config.save({
        server: {
          databasePassword: randomBytes(24).toString("hex"),
          backupKey: backupKey ?? randomBytes(32).toString("hex"),
        },
      });
    },
    start() {
      starting ??= (async () => {
        stopping = false;
        update({ status: "starting", message: "Po niset databaza…" });
        try {
          fs.mkdirSync(data, { recursive: true, mode: 0o700 });
          await startWeb();
          await initialise();
          await startPostgres();
          update({ message: "Po niset sistemi…" });
          await startApi();
          update({ status: "running", message: "" });
          startTunnel();
        } catch (error) {
          log(`${error.stack}\n`);
          await server.stop();
          update({ status: "error", message: error.message });
          throw error;
        }
      })().finally(() => (starting = null));
      return starting;
    },
    async stop() {
      stopping = true;
      stopTunnel();
      if (web) {
        web.closeAllConnections();
        await new Promise((resolve) => web.close(resolve));
        web = null;
      }
      await stopApi();
      if (databaseStarted) await stopPostgres();
      databaseStarted = false;
      update({ status: "stopped", message: "", tunnel: "off" });
    },
    // Krijon adminin e parë; lejohet vetëm kur databaza s'ka asnjë përdorues.
    createAdmin: ({ name, email, password }) =>
      node(path.join(api, "prisma/seed.js"), [], {
        ADMIN_NAME: name,
        ADMIN_EMAIL: email,
        ADMIN_PASSWORD: password,
      }),
    restore: (file) =>
      node(path.join(api, "scripts/restore.js"), [file], {
        RESTORE_CONFIRM: "RESTORE_DIGITAL_SCHOOL",
      }),
    async applySettings(patch) {
      config.save({ server: { ...settings(), ...patch } });
      if (state.status !== "running") return;
      stopTunnel();
      update({ status: "starting", message: "Po ruhen cilësimet…" });
      try {
        await stopApi();
        await startApi();
      } catch (error) {
        update({ status: "error", message: error.message });
        throw error;
      }
      update({ status: "running", message: "" });
      startTunnel();
    },
  };
  return server;
}
module.exports = { createServer, PORTS };
