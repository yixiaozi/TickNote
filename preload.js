const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("countdownApi", {
  setTrayLabel(label) {
    ipcRenderer.send("countdown:tick", label);
  },
  getTickSoundEnabled() {
    return ipcRenderer.invoke("countdown:get-tick-sound");
  },
  setTickSoundEnabled(enabled) {
    return ipcRenderer.invoke("countdown:set-tick-sound", Boolean(enabled));
  },
  onTickSoundChange(callback) {
    const listener = (_event, enabled) => callback(Boolean(enabled));
    ipcRenderer.on("countdown:tick-sound", listener);
    return () => ipcRenderer.removeListener("countdown:tick-sound", listener);
  },
  getAlertCueEnabled() {
    return ipcRenderer.invoke("countdown:get-alert-cue");
  },
  setAlertCueEnabled(enabled) {
    return ipcRenderer.invoke("countdown:set-alert-cue", Boolean(enabled));
  },
  onAlertCueChange(callback) {
    const listener = (_event, enabled) => callback(Boolean(enabled));
    ipcRenderer.on("countdown:alert-cue", listener);
    return () => ipcRenderer.removeListener("countdown:alert-cue", listener);
  },
  onReset(callback) {
    const listener = () => callback();
    ipcRenderer.on("countdown:reset", listener);
    return () => ipcRenderer.removeListener("countdown:reset", listener);
  },
  onRestartFromRemote(callback) {
    const listener = (_event, info) => callback(info || {});
    ipcRenderer.on("countdown:restart-from-remote", listener);
    return () =>
      ipcRenderer.removeListener("countdown:restart-from-remote", listener);
  },
  onRebaseDraft(callback) {
    const listener = (_event, draft) => callback(draft || null);
    ipcRenderer.on("countdown:rebase-draft", listener);
    return () => ipcRenderer.removeListener("countdown:rebase-draft", listener);
  },
  onFlushDraft(callback) {
    const listener = () => callback();
    ipcRenderer.on("countdown:flush-draft", listener);
    return () => ipcRenderer.removeListener("countdown:flush-draft", listener);
  },
  addSession(session) {
    return ipcRenderer.invoke("sessions:add", session);
  },
  saveDraft(draft) {
    return ipcRenderer.invoke("sessions:save-draft", draft);
  },
  getDraft() {
    return ipcRenderer.invoke("sessions:get-draft");
  },
  clearDraft() {
    return ipcRenderer.invoke("sessions:clear-draft");
  },
  getTagsCatalog() {
    return ipcRenderer.invoke("tags:catalog-get");
  },
  suggestTags(query) {
    return ipcRenderer.invoke("tags:suggest", query);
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
  openStats() {
    ipcRenderer.send("stats:open");
  },
  resizeHeight(contentHeight) {
    ipcRenderer.send("countdown:resize-height", contentHeight);
  },
  getLocale() {
    return ipcRenderer.invoke("app:get-locale");
  },
  onLocaleChange(callback) {
    const listener = (_event, locale) => callback(locale);
    ipcRenderer.on("app:locale", listener);
    return () => ipcRenderer.removeListener("app:locale", listener);
  },
});
