const { translate } = require("@erp/shared/src/translate.cjs");
const {
  app,
  BrowserWindow,
  protocol,
  net,
  session,
  ipcMain,
  dialog,
  shell,
  Menu,
  Notification,
  Tray,
  nativeImage,
  powerSaveBlocker,
} = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
protocol.registerSchemesAsPrivileged([
  {
    scheme: "app",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);
// Programi i instaluar pyet herën e parë: kompjuter kryesor apo i lidhur me të.
const managed = app.isPackaged || process.env.ERP_DESKTOP_SETUP === "1";
const hiddenStart = process.argv.includes("--hidden");
const bundle = app.isPackaged
  ? path.join(process.resourcesPath, "server")
  : path.join(__dirname, "../server-bundle");
let config, server, tray, mainWindow, setupWindow;
let waiting = false,
  quitting = false,
  stopped = false;
const isServer = () => managed && config.get().mode === "server";
const apiUrl = () =>
  !managed ? "" : isServer() ? server.apiUrl : (config.get().apiUrl ?? "");

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 950,
    minWidth: 1000,
    minHeight: 700,
    title: "Shkolla Digjitale • Prizren",
    icon: path.join(__dirname, "../assets/icon.png"),
    backgroundColor: "#00004E",
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: path.join(__dirname, "preload.cjs"),
      additionalArguments: [`--erp-api-url=${apiUrl()}`],
    },
  });
  mainWindow = win;
  win.on("closed", () => {
    if (mainWindow === win) mainWindow = null;
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const target = new URL(url);
      if (
        target.protocol === "https:" &&
        target.hostname === "wa.me" &&
        !target.username &&
        !target.password &&
        !target.port &&
        /^\/[1-9]\d{7,14}$/.test(target.pathname)
      )
        shell.openExternal(target.href).catch(() => {});
    } catch {}
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    if (
      !url.startsWith("app://erp/") &&
      !(!app.isPackaged && url.startsWith("http://localhost:5174/"))
    )
      event.preventDefault();
  });
  if (!app.isPackaged && process.env.ELECTRON_DEV === "1")
    win.loadURL("http://localhost:5174");
  else win.loadURL("app://erp/index.html");
}
function openSetup() {
  if (setupWindow) return focus(setupWindow);
  const win = new BrowserWindow({
    width: 760,
    height: 780,
    minWidth: 520,
    minHeight: 560,
    title: "Shkolla Digjitale ERP",
    icon: path.join(__dirname, "../assets/icon.png"),
    backgroundColor: "#f5f6fb",
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: path.join(__dirname, "setup/preload.cjs"),
    },
  });
  setupWindow = win;
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event) => event.preventDefault());
  win.on("closed", () => {
    if (setupWindow === win) setupWindow = null;
  });
  win.loadFile(path.join(__dirname, "setup/index.html"));
}
function focus(win) {
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}
function open() {
  if (mainWindow) return focus(mainWindow);
  if (managed && !config.get().mode) return openSetup();
  if (isServer() && server.state().status !== "running") {
    // Derisa niset serveri shfaqet gjendja; faqja hapet vetë kur të jetë gati.
    waiting = true;
    return openSetup();
  }
  createWindow();
}
function finishSetup() {
  waiting = false;
  runInBackground();
  // Dritarja e vjetër e mban adresën e mëparshme.
  mainWindow?.destroy();
  createWindow();
  setupWindow?.close();
}
function runInBackground() {
  if (!isServer() || tray) return;
  powerSaveBlocker.start("prevent-app-suspension");
  tray = new Tray(
    nativeImage
      .createFromPath(path.join(__dirname, "../assets/icon.png"))
      .resize({ width: 18, height: 18 }),
  );
  tray.setToolTip("Shkolla Digjitale ERP");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Hap programin", click: open },
      { label: "Cilësimet e serverit", click: openSetup },
      { type: "separator" },
      { label: "Mbyll programin dhe serverin", click: confirmQuit },
    ]),
  );
  tray.on("click", open);
}
async function confirmQuit() {
  const { response } = await dialog.showMessageBox({
    type: "warning",
    message: "Të mbyllet serveri i shkollës?",
    detail:
      "Kompjuterët dhe telefonat tjerë nuk do të mund të punojnë derisa ta hapni përsëri.",
    buttons: ["Anulo", "Mbylle"],
    defaultId: 0,
    cancelId: 0,
  });
  if (response === 1) app.quit();
}
function serverChanged(state) {
  if (setupWindow && !setupWindow.isDestroyed())
    setupWindow.webContents.send("server-state", state);
  if (waiting && state.status === "running") finishSetup();
}

if (managed && !app.requestSingleInstanceLock()) app.exit(0);
app.on("second-instance", () => app.whenReady().then(open));
app.on("before-quit", (event) => {
  quitting = true;
  if (!server || stopped) return;
  // PostgreSQL-i duhet të mbyllet pastër para se të dalë programi.
  event.preventDefault();
  server
    .stop()
    .catch(() => {})
    .finally(() => {
      stopped = true;
      app.quit();
    });
});
app.whenReady().then(() => {
  if (managed) {
    const directory = app.getPath("userData");
    config = require("./config.cjs").createConfig(directory);
    server = require("./server.cjs").createServer({
      bundle,
      dist: path.resolve(__dirname, "../dist"),
      directory,
      config,
      version: app.getVersion(),
      changed: serverChanged,
    });
    const autostart = require("./autostart.cjs").createAutostart(app);
    try {
      autostart.refresh();
    } catch (error) {
      // Nisja automatike nuk guxon ta ndalë hapjen e programit.
      console.error(error);
    }
    require("./setup-ipc.cjs").registerSetup({
      ipcMain,
      dialog,
      shell,
      BrowserWindow,
      config,
      server,
      serverAvailable: () => fs.existsSync(path.join(bundle, "apps/api")),
      autostart,
      finish: finishSetup,
    });
  }
  ipcMain.handle("open-setup", (event) => {
    if (managed && event.senderFrame?.url.startsWith("app://erp/")) openSetup();
  });
  require("./updater.cjs").setupUpdater({
    app,
    ipcMain,
    BrowserWindow,
    beforeInstall: async () => {
      if (!server) return;
      await server.stop();
      stopped = true;
    },
  });
  ipcMain.handle("save-file", async (event, data, name, language) => {
    const t = (source) => translate(source, [], language);
    const origin = event.senderFrame?.url;
    if (!(
      origin?.startsWith("app://erp/") ||
      (!app.isPackaged && origin?.startsWith("http://localhost:5174/"))
    ))
      throw new Error(t("Qasja u refuzua."));
    if (
      typeof name !== "string" ||
      name !== path.basename(name) ||
      !/^[-a-zA-Z0-9_. ]+\.(pdf|xlsx|erpbackup)$/.test(name)
    )
      throw new Error(t("Emri i skedarit është i pavlefshëm."));
    const bytes = Buffer.from(data);
    if (bytes.length > 200 * 1024 * 1024)
      throw new Error(t("Skedari është tepër i madh."));
    const choice = await dialog.showSaveDialog(
      BrowserWindow.fromWebContents(event.sender),
      {
        defaultPath: name,
        filters: [
          { name: t("Dokumenti ERP"), extensions: [name.split(".").pop()] },
        ],
      },
    );
    if (choice.canceled || !choice.filePath) return false;
    await require("node:fs/promises").writeFile(choice.filePath, bytes, {
      mode: 0o600,
    });
    return true;
  });
  ipcMain.handle("open-pdf", async (event, data, language) => {
    const t = (source) => translate(source, [], language);
    const origin = event.senderFrame?.url;
    if (!(
      origin?.startsWith("app://erp/") ||
      (!app.isPackaged && origin?.startsWith("http://localhost:5174/"))
    ))
      throw new Error(t("Qasja u refuzua."));
    const bytes = Buffer.from(data);
    if (
      bytes.length > 20 * 1024 * 1024 ||
      bytes.subarray(0, 5).toString() !== "%PDF-"
    )
      throw new Error(t("PDF i pavlefshëm."));
    const fs = require("node:fs/promises"),
      os = require("node:os");
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "erp-pdf-"));
    const file = path.join(dir, "dokument.pdf");
    await fs.writeFile(file, bytes, { mode: 0o600 });
    const viewer = new BrowserWindow({
      width: 1000,
      height: 850,
      title: t("Dokumenti - ruaj ose printo"),
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    viewer.webContents.on("before-input-event", (event, input) => {
      if (input.type === "keyDown" && input.key === "Escape") {
        event.preventDefault();
        viewer.close();
      }
    });
    viewer.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    viewer.webContents.on("will-navigate", (event) => event.preventDefault());
    viewer.on("closed", () =>
      fs.rm(dir, { recursive: true, force: true }).catch(() => {}),
    );
    await viewer.loadURL(pathToFileURL(file).toString());
  });
  const base = path.resolve(__dirname, "../dist");
  protocol.handle("app", (request) => {
    const url = new URL(request.url);
    if (url.hostname !== "erp")
      return new Response("Forbidden", { status: 403 });
    const file = path.resolve(base, "." + decodeURIComponent(url.pathname));
    if (!file.startsWith(base + path.sep))
      return new Response("Forbidden", { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  session.defaultSession.setPermissionRequestHandler(
    (_wc, _permission, callback) => callback(false),
  );
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    if (!details.url.startsWith("app://erp/"))
      return callback({ responseHeaders: details.responseHeaders });
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        "Content-Security-Policy": [
          "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src https: http://127.0.0.1:* http://localhost:*; object-src 'none'; base-uri 'self'; frame-src 'none'; worker-src 'self' blob:; font-src 'self' data: blob:",
        ],
      },
    });
  });
  if (isServer()) {
    runInBackground();
    server.start().catch(() => openSetup());
  }
  if (!hiddenStart || !isServer()) open();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) open();
  });
});
let announced = false;
app.on("window-all-closed", () => {
  if (isServer() && !quitting) {
    waiting = false;
    if (!announced && Notification.isSupported())
      new Notification({
        title: "Shkolla Digjitale ERP",
        body: "Serveri vazhdon të punojë në prapavijë.",
      }).show();
    announced = true;
    return;
  }
  if (process.platform !== "darwin") app.quit();
});
