const { contextBridge, ipcRenderer } = require("electron");
const apiArgument = process.argv.find((value) =>
  value.startsWith("--erp-api-url="),
);
contextBridge.exposeInMainWorld("desktop", {
  apiUrl: apiArgument?.slice("--erp-api-url=".length) || null,
  openSetup: () => ipcRenderer.invoke("open-setup"),
  updateStatus: () => ipcRenderer.invoke("desktop-update-status"),
  checkForUpdates: () => ipcRenderer.invoke("desktop-update-check"),
  installUpdate: () => ipcRenderer.invoke("desktop-update-install"),
  onUpdate: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on("desktop-update", listener);
    return () => ipcRenderer.removeListener("desktop-update", listener);
  },
  openPdf: (data, language) => ipcRenderer.invoke("open-pdf", data, language),
  saveFile: (data, name, language) =>
    ipcRenderer.invoke("save-file", data, name, language),
});
