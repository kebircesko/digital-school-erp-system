const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desktop", {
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
