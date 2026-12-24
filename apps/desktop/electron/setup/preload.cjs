const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("setup", {
  info: () => ipcRenderer.invoke("setup-info"),
  createServer: (data) => ipcRenderer.invoke("setup-create-server", data),
  restoreServer: (data) => ipcRenderer.invoke("setup-restore-server", data),
  connect: (address) => ipcRenderer.invoke("setup-connect", address),
  chooseBackup: () => ipcRenderer.invoke("setup-choose-backup"),
  chooseFolder: () => ipcRenderer.invoke("setup-choose-folder"),
  saveKey: () => ipcRenderer.invoke("setup-save-key"),
  saveSettings: (data) => ipcRenderer.invoke("setup-save-settings", data),
  openBackups: () => ipcRenderer.invoke("setup-open-backups"),
  restart: () => ipcRenderer.invoke("setup-restart-server"),
  finish: () => ipcRenderer.invoke("setup-finish"),
  onState: (callback) =>
    ipcRenderer.on("server-state", (_event, state) => callback(state)),
});
