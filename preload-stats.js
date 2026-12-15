const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("statsApi", {
  list() {
    return ipcRenderer.invoke("sessions:list");
  },
  add(session) {
    return ipcRenderer.invoke("sessions:add", session);
  },
  update(payload) {
    return ipcRenderer.invoke("sessions:update", payload);
  },
  dismissGap(gapId) {
    return ipcRenderer.invoke("sessions:dismiss-gap", gapId);
  },
  getDismissedGaps() {
    return ipcRenderer.invoke("sessions:dismissed-gaps");
  },
  close() {
    ipcRenderer.send("stats:close");
  },
  getPrefs() {
    return ipcRenderer.invoke("stats:get-prefs");
  },
  setPrefs(patch) {
    return ipcRenderer.invoke("stats:set-prefs", patch);
  },
  onPrefs(callback) {
    const listener = (_event, prefs) => callback(prefs);
    ipcRenderer.on("stats:prefs", listener);
    return () => ipcRenderer.removeListener("stats:prefs", listener);
  },
  onData(callback) {
    const listener = (_event, sessions) => callback(sessions);
    ipcRenderer.on("stats:data", listener);
    return () => ipcRenderer.removeListener("stats:data", listener);
  },
  getLocale() {
    return ipcRenderer.invoke("app:get-locale");
  },
  onLocaleChange(callback) {
    const listener = (_event, locale) => callback(locale);
    ipcRenderer.on("app:locale", listener);
    return () => ipcRenderer.removeListener("app:locale", listener);
  },
  pickAttachments() {
    return ipcRenderer.invoke("attachments:pick");
  },
  saveAttachmentBuffer(payload) {
    return ipcRenderer.invoke("attachments:from-buffer", payload);
  },
  readAttachmentPreview(sha256) {
    return ipcRenderer.invoke("attachments:read-preview", sha256);
  },
  openAttachment(sha256, name) {
    return ipcRenderer.invoke("attachments:open", sha256, name);
  },
  getTagsCatalog() {
    return ipcRenderer.invoke("tags:catalog-get");
  },
  setTagsCatalog(catalog) {
    return ipcRenderer.invoke("tags:catalog-set", { catalog });
  },
  suggestTags(query) {
    return ipcRenderer.invoke("tags:suggest", query);
  },
});
