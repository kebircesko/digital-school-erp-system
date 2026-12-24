const { existsSync } = require("node:fs");
const path = require("node:path");

function trustedSender(event) {
  if (event.senderFrame !== event.sender.mainFrame) return false;
  try {
    const url = new URL(event.senderFrame.url);
    return url.protocol === "app:" && url.hostname === "erp";
  } catch {
    return false;
  }
}

function setupUpdater({
  app,
  ipcMain,
  BrowserWindow,
  updater,
  beforeInstall = async () => {},
  platform = process.platform,
  appImage = process.env.APPIMAGE,
  configured = existsSync(
    path.join(process.resourcesPath || "", "app-update.yml"),
  ),
}) {
  const supported =
    platform === "win32" || (platform === "linux" && Boolean(appImage));
  const enabled = app.isPackaged && supported && configured;
  let state = {
    status: enabled ? "idle" : "disabled",
    version: app.getVersion(),
    availableVersion: null,
    percent: 0,
    reason: !app.isPackaged
      ? "development"
      : !supported
        ? "unsupported"
        : !configured
          ? "unconfigured"
          : null,
  };
  const update = (patch) => {
    state = { ...state, ...patch };
    for (const window of BrowserWindow.getAllWindows()) {
      if (
        !window.isDestroyed() &&
        window.webContents.getURL().startsWith("app://erp/")
      )
        window.webContents.send("desktop-update", state);
    }
  };
  const fail = () => update({ status: "error", percent: 0 });
  let autoUpdater;
  function check() {
    if (
      !enabled ||
      ["checking", "downloading", "downloaded", "installing"].includes(
        state.status,
      )
    )
      return;
    update({ status: "checking", percent: 0, availableVersion: null });
    try {
      Promise.resolve(autoUpdater.checkForUpdates()).catch(fail);
    } catch {
      fail();
    }
  }
  for (const [channel, handler] of Object.entries({
    "desktop-update-status": () => state,
    "desktop-update-check": () => {
      check();
      return state;
    },
    "desktop-update-install": () => {
      if (state.status !== "downloaded") return state;
      update({ status: "installing" });
      setImmediate(async () => {
        try {
          await beforeInstall();
          autoUpdater.quitAndInstall(false, true);
        } catch {
          fail();
        }
      });
      return state;
    },
  })) {
    ipcMain.handle(channel, (event) => {
      if (!trustedSender(event)) throw new Error("Qasja u refuzua.");
      return handler();
    });
  }
  if (!enabled) return;
  autoUpdater = updater || require("electron-updater").autoUpdater;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.allowPrerelease = false;
  autoUpdater.allowDowngrade = false;
  autoUpdater.on("error", fail);
  autoUpdater.on("checking-for-update", () => update({ status: "checking" }));
  autoUpdater.on("update-available", (info) =>
    update({
      status: "downloading",
      availableVersion: info.version,
      percent: 0,
    }),
  );
  autoUpdater.on("update-not-available", () =>
    update({ status: "up-to-date", availableVersion: null, percent: 0 }),
  );
  autoUpdater.on("download-progress", (progress) =>
    update({
      status: "downloading",
      percent: Math.min(
        100,
        Math.max(0, Math.round(Number(progress.percent) || 0)),
      ),
    }),
  );
  autoUpdater.on("update-downloaded", (info) =>
    update({
      status: "downloaded",
      availableVersion: info.version,
      percent: 100,
    }),
  );
  const startup = setTimeout(check, 10000);
  const timer = setInterval(check, 4 * 60 * 60 * 1000);
  startup.unref();
  timer.unref();
  app.once("before-quit", () => {
    clearTimeout(startup);
    clearInterval(timer);
  });
}
module.exports = { setupUpdater };
