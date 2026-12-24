const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const PAGE = path.join(__dirname, "setup/index.html");
// Pranon "erp.shkolla.com", "https://erp.shkolla.com/" ose adresën me /api.
function parseAddress(value) {
  let url;
  try {
    url = new URL(String(value).trim());
  } catch {
    throw new Error("Adresa nuk është e vlefshme.");
  }
  if (url.protocol !== "https:" || url.username || url.password)
    throw new Error("Adresa duhet të fillojë me https://");
  const base = url.pathname.replace(/\/+$/, "");
  return `${url.origin}${base || "/api"}`;
}
function parseHost(value) {
  const text = String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/^https:\/\//, "")
    .replace(/\/+$/, "");
  if (text && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(text))
    throw new Error("Adresa publike duhet të jetë si erp.shkolla.com");
  return text;
}
function validateAdmin({ name, email, password, repeat }) {
  if (![name, email, password].every((value) => typeof value === "string"))
    throw new Error("Plotësoni të gjitha fushat.");
  if (!name.trim()) throw new Error("Shkruani emrin.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
    throw new Error("Emaili nuk është i vlefshëm.");
  if (password.length < 12)
    throw new Error("Fjalëkalimi duhet të ketë të paktën 12 karaktere.");
  if (password !== repeat) throw new Error("Fjalëkalimet nuk përputhen.");
  return { name: name.trim(), email: email.trim(), password };
}

function registerSetup({
  ipcMain,
  dialog,
  shell,
  BrowserWindow,
  config,
  server,
  serverAvailable,
  autostart,
  finish,
}) {
  const page = pathToFileURL(PAGE).toString();
  const handle = (channel, action) =>
    ipcMain.handle(channel, async (event, data) => {
      if (
        event.senderFrame !== event.sender.mainFrame ||
        event.senderFrame.url.split(/[?#]/)[0] !== page
      )
        throw new Error("Qasja u refuzua.");
      try {
        return await action(data, BrowserWindow.fromWebContents(event.sender));
      } catch (error) {
        return { error: error.message };
      }
    });
  const first = () => {
    if (config.get().mode === "server")
      throw new Error("Ky kompjuter është konfiguruar tashmë.");
    if (!serverAvailable())
      throw new Error("Ky instalim nuk e përmban serverin.");
  };
  // Një vendosje e ndërprerë lejohet të provohet përsëri me të njëjtat sekrete.
  async function install(create) {
    try {
      await server.start();
      await create();
    } catch (error) {
      await server.stop();
      throw error;
    }
    config.save({ mode: "server" });
    autostart.set(true);
    return { key: config.get().server.backupKey };
  }
  handle("setup-info", () => {
    const { mode, apiUrl, server: settings } = config.get();
    return {
      mode: mode ?? null,
      serverAvailable: serverAvailable(),
      address: apiUrl?.replace(/\/api$/, "") ?? "",
      state: server.state(),
      settings:
        mode === "server"
          ? {
              autostart: autostart.get(),
              publicHost: settings.publicHost ?? "",
              tunnelToken: settings.tunnelToken ?? "",
              backupCopyDir: settings.backupCopyDir ?? "",
              options: settings.options ?? {},
              webAddress: `http://localhost:${server.ports.web}`,
            }
          : null,
    };
  });
  handle("setup-create-server", async (data) => {
    first();
    const admin = validateAdmin(data ?? {});
    server.prepare();
    return install(() => server.createAdmin(admin));
  });
  handle("setup-restore-server", async ({ file, key } = {}) => {
    first();
    if (!/^[0-9a-f]{64}$/.test(key ?? ""))
      throw new Error("Çelësi duhet të ketë 64 shenja (0-9, a-f).");
    if (path.extname(String(file)) !== ".erpbackup")
      throw new Error("Zgjidhni një file .erpbackup.");
    server.prepare(key);
    config.save({ server: { ...config.get().server, backupKey: key } });
    return install(() => server.restore(file));
  });
  handle("setup-connect", async (address) => {
    if (config.get().mode === "server")
      throw new Error("Ky është kompjuteri kryesor.");
    const apiUrl = parseAddress(address);
    let status;
    try {
      const reply = await fetch(`${apiUrl}/auth/me`, {
        signal: AbortSignal.timeout(10000),
      });
      status = reply.status;
    } catch {}
    if (status !== 401)
      throw new Error(
        "Në këtë adresë nuk u gjet sistemi i shkollës. Kontrolloni adresën dhe nëse kompjuteri kryesor është i ndezur.",
      );
    config.save({ mode: "client", apiUrl });
    finish();
  });
  handle("setup-choose-backup", async (_data, window) => {
    const choice = await dialog.showOpenDialog(window, {
      properties: ["openFile"],
      filters: [{ name: "Kopje rezervë", extensions: ["erpbackup"] }],
    });
    return choice.filePaths[0] ?? null;
  });
  handle("setup-choose-folder", async (_data, window) => {
    const choice = await dialog.showOpenDialog(window, {
      properties: ["openDirectory", "createDirectory"],
    });
    return choice.filePaths[0] ?? null;
  });
  handle("setup-save-key", async (_data, window) => {
    const choice = await dialog.showSaveDialog(window, {
      defaultPath: "celesi-i-kopjeve-rezerve.txt",
    });
    if (!choice.filePath) return;
    await fs.writeFile(
      choice.filePath,
      `Shkolla Digjitale ERP - çelësi i kopjeve rezervë\r\n\r\n${config.get().server.backupKey}\r\n\r\nMos ia jepni askujt. Pa këtë çelës kopjet rezervë nuk hapen.\r\n`,
      { mode: 0o600 },
    );
  });
  handle("setup-save-settings", async (data) => {
    const publicHost = parseHost(data.publicHost);
    const tunnelToken = String(data.tunnelToken ?? "").trim();
    if (tunnelToken && !publicHost)
      throw new Error("Shkruani edhe adresën publike.");
    const options = {};
    for (const key of server.options) {
      const value = String(data.options?.[key] ?? "").trim();
      if (/[\r\n]/.test(value) || value.length > 500)
        throw new Error("Një nga fushat nuk është e vlefshme.");
      if (value) options[key] = value;
    }
    autostart.set(Boolean(data.autostart));
    await server.applySettings({
      publicHost,
      tunnelToken,
      backupCopyDir: String(data.backupCopyDir ?? ""),
      options,
    });
  });
  handle("setup-open-backups", async () => {
    await fs.mkdir(server.backups, { recursive: true, mode: 0o700 });
    const problem = await shell.openPath(server.backups);
    if (problem) throw new Error(problem);
  });
  handle("setup-restart-server", async () => {
    await server.stop();
    await server.start();
  });
  handle("setup-finish", () => finish());
}
module.exports = {
  registerSetup,
  parseAddress,
  parseHost,
  validateAdmin,
  PAGE,
};
