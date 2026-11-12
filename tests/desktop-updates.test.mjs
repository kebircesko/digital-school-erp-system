import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import updater from "../apps/desktop/electron/updater.cjs";
const { setupUpdater } = updater;
function fixture(t, overrides = {}) {
  const app = new EventEmitter();
  Object.assign(app, { isPackaged: true, getVersion: () => "0.1.7" });
  const source = new EventEmitter();
  let checks = 0,
    installs = 0;
  source.checkForUpdates = async () => {
    checks++;
  };
  source.quitAndInstall = () => {
    installs++;
  };
  const handlers = new Map(),
    notifications = [];
  const mainFrame = { url: "app://erp/index.html" };
  const event = { senderFrame: mainFrame, sender: { mainFrame } };
  setupUpdater({
    app,
    updater: source,
    configured: true,
    platform: "win32",
    ipcMain: { handle: (name, handler) => handlers.set(name, handler) },
    BrowserWindow: {
      getAllWindows: () => [
        {
          isDestroyed: () => false,
          webContents: {
            getURL: () => "app://erp/index.html",
            send: (_channel, state) => notifications.push(state),
          },
        },
      ],
    },
    ...overrides,
  });
  t.after(() => app.emit("before-quit"));
  return {
    app,
    source,
    handlers,
    event,
    notifications,
    checks: () => checks,
    installs: () => installs,
    invoke: (name) => handlers.get(`desktop-update-${name}`)(event),
  };
}

test("Windows update lifecycle downloads automatically and installs only after an explicit request", async (t) => {
  const f = fixture(t);
  assert.equal(f.invoke("status").version, "0.1.7");
  assert.equal(f.source.autoDownload, true);
  assert.equal(f.source.autoInstallOnAppQuit, false);
  assert.equal(f.source.allowDowngrade, false);
  f.invoke("install");
  assert.equal(f.installs(), 0);
  f.invoke("check");
  f.invoke("check");
  assert.equal(f.checks(), 1);
  f.source.emit("update-available", { version: "0.1.8" });
  f.source.emit("download-progress", { percent: 39.8 });
  assert.equal(f.invoke("status").percent, 40);
  f.source.emit("update-downloaded", { version: "0.1.8" });
  assert.equal(f.invoke("status").status, "downloaded");
  assert.equal(f.installs(), 0);
  f.invoke("check");
  assert.equal(f.checks(), 1);
  f.invoke("install");
  f.invoke("install");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(f.installs(), 1);
  assert.equal(f.notifications.at(-1).status, "installing");
});

test("Linux updates require AppImage, while development and unconfigured installations do not check", (t) => {
  const linux = fixture(t, {
    platform: "linux",
    appImage: "/opt/ERP.AppImage",
  });
  linux.invoke("check");
  assert.equal(linux.checks(), 1);
  for (const options of [
    { platform: "linux", appImage: undefined },
    { configured: false },
    {
      app: Object.assign(new EventEmitter(), {
        isPackaged: false,
        getVersion: () => "0.1.7",
      }),
    },
  ]) {
    const f = fixture(t, options);
    assert.equal(f.invoke("status").status, "disabled");
    f.invoke("check");
    f.invoke("install");
    assert.equal(f.checks(), 0);
    assert.equal(f.installs(), 0);
  }
});

test("update IPC rejects remote origins, spoofed hosts, and subframes", (t) => {
  const f = fixture(t);
  for (const url of [
    "https://example.com/",
    "app://erp.evil/index.html",
    "file:///tmp/test.html",
  ]) {
    const mainFrame = { url };
    assert.throws(
      () =>
        f.handlers.get("desktop-update-check")({
          senderFrame: mainFrame,
          sender: { mainFrame },
        }),
      /refuzua/,
    );
  }
  assert.throws(
    () =>
      f.handlers.get("desktop-update-install")({
        senderFrame: { url: "app://erp/index.html" },
        sender: { mainFrame: {} },
      }),
    /refuzua/,
  );
  assert.equal(f.checks(), 0);
});

test("network and installation errors are recoverable and expose no raw provider details", async (t) => {
  const f = fixture(t);
  f.source.checkForUpdates = async () => {
    throw new Error("private provider details");
  };
  f.invoke("check");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(f.invoke("status").status, "error");
  assert.equal(JSON.stringify(f.invoke("status")).includes("private"), false);
  f.source.checkForUpdates = async () => f.source.emit("update-not-available");
  f.invoke("check");
  assert.equal(f.invoke("status").status, "up-to-date");
  f.source.emit("update-downloaded", { version: "0.1.8" });
  f.source.quitAndInstall = () => {
    throw new Error("failure");
  };
  f.invoke("install");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(f.invoke("status").status, "error");
});
