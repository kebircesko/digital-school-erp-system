const fs = require("node:fs");
const path = require("node:path");

// Nisja bashkë me kompjuterin (kur përdoruesi hyn në llogarinë e vet).
function createAutostart(app) {
  if (process.platform !== "linux")
    return {
      get: () => app.getLoginItemSettings({ args: ["--hidden"] }).openAtLogin,
      set: (openAtLogin) =>
        app.isPackaged &&
        app.setLoginItemSettings({ openAtLogin, args: ["--hidden"] }),
      refresh() {},
    };
  const file = path.join(
    app.getPath("appData"),
    "autostart/digital-school-erp.desktop",
  );
  const autostart = {
    get: () => fs.existsSync(file),
    set(enabled) {
      if (!enabled) return fs.rmSync(file, { force: true });
      if (!app.isPackaged) return;
      // AppImage-i hapet nga një dosje e përkohshme; duhet rruga e vetë file-it.
      const command = (process.env.APPIMAGE ?? process.execPath).replace(
        /["`$\\]/g,
        "\\$&",
      );
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(
        file,
        `[Desktop Entry]\nType=Application\nName=Shkolla Digjitale ERP\nExec="${command}" --hidden\nX-GNOME-Autostart-enabled=true\n`,
      );
    },
    // Përditësimi e fshin AppImage-in e vjetër dhe i riu ka emër tjetër.
    refresh() {
      if (!autostart.get()) return;
      const command = fs
        .readFileSync(file, "utf8")
        .match(/^Exec="((?:\\.|[^"\\])*)"/m)?.[1]
        .replace(/\\(.)/g, "$1");
      if (command && !fs.existsSync(command)) autostart.set(true);
    },
  };
  return autostart;
}
module.exports = { createAutostart };
