const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("jobAngler", {
  run: async (op, args) => {
    const result = await ipcRenderer.invoke("jobAngler", op, args);
    if (result.error) throw Error(result.error);
    return result.data;
  },
  listen: (fn) => {
    const handler = (_event, data) => fn(data);
    ipcRenderer.on("update", handler);
    return () => ipcRenderer.removeListener("update", handler);
  },
});
