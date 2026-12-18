const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  nativeImage,
  screen,
  ipcMain,
  dialog,
  shell,
  powerMonitor,
} = require("electron");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const {
  DEFAULT_API_BASE,
  createAccountClient,
  mergeSessions,
  findRecentForeignSessions,
  selectSessionsToPush,
  maxSessionStamp,
} = require("./sync-account");
const {
  createLocalMcpServer,
  newLocalMcpToken,
} = require("./mcp-local");
const { t, setLocale, normalizeLocale } = require("./i18n");
const {
  normalizeTagList,
  extractTagsFromNote,
  normalizeCatalog,
  catalogPaths,
  catalogPathRewrites,
  rewriteTagList,
  ensureCatalogPaths,
} = require("./tag-utils");

const ABOUT_GITHUB = "https://github.com/yixiaozi";
const ABOUT_WEBSITE = "https://wangyang.wiki/";
const TIMELINE_URL = "https://timeline.wangyang.wiki";
const APP_DISPLAY_NAME = "TickNote";

const WINDOW_WIDTH = 280;
const WINDOW_HEIGHT_BASE = 132;
const STATS_WIDTH = 520;
const STATS_HEIGHT = 640;
const STATS_MINI_WIDTH = 360;
const STATS_MINI_HEIGHT = 260;

/** @type {BrowserWindow | null} */
let mainWindow = null;
/** @type {BrowserWindow | null} */
let statsWindow = null;
/** @type {BrowserWindow | null} */
let settingsWindow = null;
/** @type {Tray | null} */
let tray = null;
let tickSoundEnabled = true;
/** Last 3-2-1 and end-of-minute beeps. Independent of per-second ticks. */
let alertCueEnabled = true;
/** @type {string} */
let dataDir = "";
/** @type {string} */
let machineName = "";
/** @type {string} */
let accountToken = "";
/** @type {string} */
let accountUsername = "";
/** @type {string} */
let syncApiBase = DEFAULT_API_BASE;
let mcpEnabled = false;
let mcpPort = 3927;
/** @type {string} */
let mcpToken = "";
/** @type {string} */
let mcpLastError = "";
/** @type {"en" | "zh"} */
let appLocale = "en";
/** @type {ReturnType<typeof createLocalMcpServer> | null} */
let localMcp = null;
/** @type {string | null} */
let lastSyncAt = null;
/** Cursor for dirty push — only sessions newer than this stamp are uploaded. */
/** @type {string | null} */
let lastPushAt = null;
/** Last successful full (non-incremental) pull — used to heal missed rows. */
/** @type {string | null} */
let lastFullPullAt = null;
/** Attachment shas already known present on the server (skip re-upload). */
/** @type {Set<string>} */
let uploadedAttachmentShas = new Set();
/** How often startup/timer may force a full history pull to heal sync holes. */
const FULL_PULL_EVERY_MS = 6 * 60 * 60 * 1000;
/** Tray turns red when logged-in and no HTTP contact for this long. */
const TRAY_STALE_CONTACT_MS = 60 * 1000;
/** @type {string[]} */
let dismissedGaps = [];
/** @type {NodeJS.Timeout | null} */
let syncTimer = null;
/** @type {NodeJS.Timeout | null} */
let trayContactTimer = null;
/** Last HTTP response from the sync server (ms), not last data change. */
/** @type {number | null} */
let lastServerContactAt = null;
/** @type {string} */
let lastTrayCountdownLabel = "1:00";
/** @type {boolean | null} */
let trayIconIsStale = null;
/** @type {import('electron').NativeImage | null} */
let trayIconOk = null;
/** @type {import('electron').NativeImage | null} */
let trayIconStale = null;
/** @type {BrowserWindow | null} */
let aboutWindow = null;

const accountApi = createAccountClient(() => ({
  apiBase: syncApiBase,
  locale: appLocale,
  token: accountToken,
  onServerContact: markServerContact,
}));

function detectPortableRoot() {
  if (process.env.PORTABLE_EXECUTABLE_DIR) {
    return path.resolve(process.env.PORTABLE_EXECUTABLE_DIR);
  }
  try {
    if (app.isPackaged) {
      const exeDir = path.resolve(path.dirname(process.execPath));
      if (fs.existsSync(path.join(exeDir, "portable.json"))) {
        return exeDir;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

const PORTABLE_ROOT = detectPortableRoot();

function pointerPath() {
  return path.join(app.getPath("userData"), "datapath.json");
}

function getDataDir() {
  return dataDir || PORTABLE_ROOT || app.getPath("userData");
}

function SETTINGS_PATH() {
  return path.join(getDataDir(), "settings.json");
}

function SESSIONS_PATH() {
  return path.join(getDataDir(), "sessions.json");
}

function TAGS_CATALOG_PATH() {
  return path.join(getDataDir(), "tags-catalog.json");
}

function DRAFT_PATH() {
  return path.join(getDataDir(), "draft.json");
}

function ATTACHMENTS_DIR() {
  const dir = path.join(getDataDir(), "attachments");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function attachmentLocalPath(sha256) {
  return path.join(ATTACHMENTS_DIR(), String(sha256 || "").toLowerCase());
}

function loadDataPathConfig() {
  if (PORTABLE_ROOT) {
    dataDir = PORTABLE_ROOT;
    return true;
  }
  const cfg = readJson(pointerPath(), {});
  if (cfg && typeof cfg.dataDir === "string" && cfg.dataDir.trim()) {
    dataDir = path.resolve(cfg.dataDir.trim());
    return Boolean(cfg.configured);
  }
  dataDir = app.getPath("userData");
  return false;
}

function saveDataPathConfig(dir, configured = true) {
  dataDir = path.resolve(dir);
  writeJson(pointerPath(), {
    dataDir,
    configured: Boolean(configured),
  });
  if (PORTABLE_ROOT) {
    try {
      writeJson(path.join(PORTABLE_ROOT, "portable.json"), {
        dataDir: ".",
        configured: true,
      });
    } catch {
      // ignore
    }
  }
  try {
    fs.mkdirSync(dataDir, { recursive: true });
  } catch {
    // ignore
  }
}

function copyDataFile(fromPath, toPath) {
  if (!fs.existsSync(fromPath) || fromPath === toPath) return;
  fs.mkdirSync(path.dirname(toPath), { recursive: true });
  if (!fs.existsSync(toPath)) {
    fs.copyFileSync(fromPath, toPath);
  }
}

function migrateDataDir(fromDir, toDir) {
  if (!fromDir || !toDir || fromDir === toDir) return;
  fs.mkdirSync(toDir, { recursive: true });
  for (const name of ["sessions.json", "settings.json", "draft.json"]) {
    copyDataFile(path.join(fromDir, name), path.join(toDir, name));
  }
}

async function ensureDataDirectoryConfigured() {
  if (PORTABLE_ROOT) {
    saveDataPathConfig(PORTABLE_ROOT, true);
    migrateDataDir(app.getPath("userData"), PORTABLE_ROOT);
    return;
  }

  const alreadyConfigured = loadDataPathConfig();
  if (alreadyConfigured && fs.existsSync(getDataDir())) {
    try {
      fs.mkdirSync(getDataDir(), { recursive: true });
    } catch {
      // ignore
    }
    return;
  }

  const legacyDir = app.getPath("userData");
  const defaultDir = path.join(app.getPath("documents"), "TickNote");
  const result = await dialog.showMessageBox({
    type: "question",
    title: t("dialog.data_first_title"),
    message: t("dialog.data_first_msg"),
    detail: t("dialog.data_first_detail"),
    buttons: [
      t("dialog.data_pick"),
      t("dialog.data_default"),
      t("dialog.data_cancel"),
    ],
    defaultId: 0,
    cancelId: 2,
  });

  let target = defaultDir;
  if (result.response === 0) {
    const picked = await dialog.showOpenDialog({
      title: t("dialog.data_folder_title"),
      defaultPath: defaultDir,
      properties: ["openDirectory", "createDirectory"],
    });
    if (!picked.canceled && picked.filePaths[0]) {
      target = picked.filePaths[0];
    }
  }

  saveDataPathConfig(target, true);
  migrateDataDir(legacyDir, target);
}

async function changeDataDirectory() {
  const current = getDataDir();
  const picked = await dialog.showOpenDialog({
    title: t("dialog.data_new_title"),
    defaultPath: current,
    properties: ["openDirectory", "createDirectory"],
  });
  if (picked.canceled || !picked.filePaths[0]) return;

  const next = path.resolve(picked.filePaths[0]);
  if (next === current) return;

  const migrate = await dialog.showMessageBox({
    type: "question",
    title: t("dialog.migrate_title"),
    message: t("dialog.migrate_msg"),
    detail: t("dialog.migrate_detail", { current, next }),
    buttons: [
      t("dialog.migrate_copy"),
      t("dialog.migrate_switch"),
      t("dialog.data_cancel"),
    ],
    defaultId: 0,
    cancelId: 2,
  });
  if (migrate.response === 2) return;

  if (migrate.response === 0) {
    migrateDataDir(current, next);
  }

  saveDataPathConfig(next, true);
  loadSettings();
  broadcastSessions(loadSessions());
  refreshTrayMenu();
  broadcastSettings();
  dialog.showMessageBox({
    type: "info",
    title: t("dialog.updated_title"),
    message: t("dialog.updated_msg"),
    detail: next,
    buttons: [t("common.ok")],
  });
}
const statsPrefs = {
  alwaysOnTop: false,
  locked: false,
  opacity: 1,
  mini: false,
  showDevice: false,
  x: null,
  y: null,
  width: STATS_WIDTH,
  height: STATS_HEIGHT,
  miniX: null,
  miniY: null,
  normalX: null,
  normalY: null,
  normalWidth: STATS_WIDTH,
  normalHeight: STATS_HEIGHT,
};

function readJson(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
}

function defaultMachineName() {
  return (os.hostname() || t("common.local_machine")).trim() || t("common.local_machine");
}

function getDeviceLabel() {
  const name = (machineName || defaultMachineName()).trim() || defaultMachineName();
  return `${name} · ${APP_DISPLAY_NAME}`;
}

function loadSettings() {
  const data = readJson(SETTINGS_PATH(), {});
  if (typeof data.tickSoundEnabled === "boolean") {
    tickSoundEnabled = data.tickSoundEnabled;
  }
  if (typeof data.alertCueEnabled === "boolean") {
    alertCueEnabled = data.alertCueEnabled;
  }
  if (typeof data.machineName === "string" && data.machineName.trim()) {
    machineName = data.machineName.trim();
  } else {
    machineName = defaultMachineName();
  }
  if (typeof data.accountToken === "string") {
    accountToken = data.accountToken;
  }
  if (typeof data.accountUsername === "string") {
    accountUsername = data.accountUsername;
  }
  if (typeof data.syncApiBase === "string" && data.syncApiBase.trim()) {
    syncApiBase = data.syncApiBase.trim();
  }
  if (typeof data.lastSyncAt === "string") {
    lastSyncAt = data.lastSyncAt;
  }
  if (typeof data.lastPushAt === "string") {
    lastPushAt = data.lastPushAt;
  }
  if (typeof data.lastFullPullAt === "string") {
    lastFullPullAt = data.lastFullPullAt;
  }
  if (Array.isArray(data.uploadedAttachmentShas)) {
    uploadedAttachmentShas = new Set(
      data.uploadedAttachmentShas
        .map((s) =>
          String(s || "")
            .trim()
            .toLowerCase()
        )
        .filter((s) => /^[a-f0-9]{64}$/.test(s))
        .slice(0, 20000)
    );
  }
  if (typeof data.mcpEnabled === "boolean") {
    mcpEnabled = data.mcpEnabled;
  }
  if (typeof data.mcpPort === "number" && data.mcpPort > 0 && data.mcpPort < 65536) {
    mcpPort = Math.floor(data.mcpPort);
  }
  if (typeof data.mcpToken === "string") {
    mcpToken = data.mcpToken;
  }
  if (typeof data.locale === "string") {
    appLocale = normalizeLocale(data.locale);
    setLocale(appLocale);
  } else {
    appLocale = "en";
    setLocale("en");
  }
  if (Array.isArray(data.dismissedGaps)) {
    dismissedGaps = data.dismissedGaps.map(String).slice(0, 2000);
  }
  if (data.stats && typeof data.stats === "object") {
    if (typeof data.stats.alwaysOnTop === "boolean") {
      statsPrefs.alwaysOnTop = data.stats.alwaysOnTop;
    }
    if (typeof data.stats.locked === "boolean") {
      statsPrefs.locked = data.stats.locked;
    }
    if (typeof data.stats.opacity === "number") {
      statsPrefs.opacity = Math.min(1, Math.max(0.45, data.stats.opacity));
    }
    if (typeof data.stats.mini === "boolean") {
      statsPrefs.mini = data.stats.mini;
    }
    if (typeof data.stats.showDevice === "boolean") {
      statsPrefs.showDevice = data.stats.showDevice;
    }
    if (typeof data.stats.x === "number") statsPrefs.x = data.stats.x;
    if (typeof data.stats.y === "number") statsPrefs.y = data.stats.y;
    if (typeof data.stats.width === "number") statsPrefs.width = data.stats.width;
    if (typeof data.stats.height === "number") {
      statsPrefs.height = data.stats.height;
    }
    if (typeof data.stats.normalX === "number") {
      statsPrefs.normalX = data.stats.normalX;
    }
    if (typeof data.stats.normalY === "number") {
      statsPrefs.normalY = data.stats.normalY;
    }
    if (typeof data.stats.normalWidth === "number") {
      statsPrefs.normalWidth = data.stats.normalWidth;
    }
    if (typeof data.stats.normalHeight === "number") {
      statsPrefs.normalHeight = data.stats.normalHeight;
    }
    if (typeof data.stats.miniX === "number") statsPrefs.miniX = data.stats.miniX;
    if (typeof data.stats.miniY === "number") statsPrefs.miniY = data.stats.miniY;
  }
}

function saveSettings() {
  try {
    writeJson(SETTINGS_PATH(), {
      tickSoundEnabled,
      alertCueEnabled,
      machineName: machineName || defaultMachineName(),
      accountToken,
      accountUsername,
      syncApiBase,
      lastSyncAt,
      lastPushAt,
      lastFullPullAt,
      uploadedAttachmentShas: [...uploadedAttachmentShas].slice(-20000),
      mcpEnabled,
      mcpPort,
      mcpToken,
      locale: appLocale || "en",
      dismissedGaps,
      stats: { ...statsPrefs },
    });
  } catch {
    // Ignore persistence failures.
  }
}

function createCenteredPromptWindow({ width, height, title }) {
  const promptWindow = new BrowserWindow({
    width,
    height,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    frame: false,
    transparent: false,
    hasShadow: true,
    skipTaskbar: true,
    alwaysOnTop: true,
    autoHideMenuBar: true,
    show: false,
    center: true,
    title,
    backgroundColor: "#161a21",
    webPreferences: {
      contextIsolation: false,
      nodeIntegration: true,
      sandbox: false,
    },
  });
  promptWindow.setMenuBarVisibility(false);
  promptWindow.setSkipTaskbar(true);
  promptWindow.once("ready-to-show", () => {
    promptWindow.center();
    promptWindow.show();
    promptWindow.focus();
  });
  return promptWindow;
}

function promptText({ title, message, defaultValue }) {
  return new Promise((resolve) => {
    const promptWindow = createCenteredPromptWindow({
      width: 400,
      height: 210,
      title,
    });

    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      if (!promptWindow.isDestroyed()) promptWindow.close();
      resolve(value);
    };

    const html = `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8" />
<style>
  html,body{margin:0;height:100%;background:#161a21;color:#e8edf5;font:14px/1.4 "Segoe UI","Microsoft YaHei",sans-serif}
  body{display:flex;flex-direction:column;padding:16px;box-sizing:border-box;gap:10px;-webkit-app-region:drag;border:1px solid #2a3342}
  h1{margin:0;font-size:15px;font-weight:700}
  p{margin:0;opacity:.86;font-size:13px;-webkit-app-region:no-drag}
  input{width:100%;box-sizing:border-box;border:1px solid #2d3542;border-radius:8px;background:#0f1319;color:#e8edf5;padding:9px 10px;outline:none;-webkit-app-region:no-drag}
  input:focus{border-color:#5b8def}
  .actions{display:flex;justify-content:flex-end;gap:8px;margin-top:auto;-webkit-app-region:no-drag}
  button{border:0;border-radius:8px;padding:7px 14px;cursor:pointer;font:inherit}
  .cancel{background:#2a313c;color:#d7dde8}
  .ok{background:#3d6fd8;color:#fff}
</style></head><body>
  <h1>${title.replace(/[<>&]/g, "")}</h1>
  <p id="msg"></p>
  <input id="value" spellcheck="false" />
  <div class="actions">
    <button class="cancel" id="cancel" type="button">${t("common.cancel")}</button>
    <button class="ok" id="ok" type="button">${t("common.ok")}</button>
  </div>
  <script>
    const { ipcRenderer } = require("electron");
    const input = document.getElementById("value");
    document.getElementById("msg").textContent = ${JSON.stringify(message)};
    input.value = ${JSON.stringify(defaultValue || "")};
    const submit = () => ipcRenderer.send("prompt:result", input.value);
    const cancel = () => ipcRenderer.send("prompt:result", null);
    document.getElementById("ok").onclick = submit;
    document.getElementById("cancel").onclick = cancel;
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") submit();
      if (e.key === "Escape") cancel();
    });
    input.focus();
    input.select();
  </script>
</body></html>`;

    const onResult = (_event, value) => {
      if (_event.sender !== promptWindow.webContents) return;
      ipcMain.removeListener("prompt:result", onResult);
      finish(typeof value === "string" ? value : null);
    };
    ipcMain.on("prompt:result", onResult);
    promptWindow.on("closed", () => {
      ipcMain.removeListener("prompt:result", onResult);
      finish(null);
    });
    promptWindow.loadURL(
      `data:text/html;charset=utf-8,${encodeURIComponent(html)}`
    );
  });
}

function rewriteSessionDevices(oldName, oldLabel, newLabel) {
  const now = new Date().toISOString();
  const sessions = loadSessions().map((session) => {
    const current = String(session.device || "").trim();
    const shouldRewrite =
      !current ||
      current === oldLabel ||
      current === oldName ||
      (oldName && current.startsWith(`${oldName} ·`)) ||
      (oldLabel && current === oldLabel);
    if (!shouldRewrite) return session;
    return {
      ...session,
      device: newLabel,
      updatedAt: now,
    };
  });
  saveSessions(sessions);
  broadcastSessions(sessions);
  return sessions.length;
}

async function changeMachineName() {
  const current = machineName || defaultMachineName();
  const oldName = current;
  const oldLabel = getDeviceLabel();
  const next = await promptText({
    title: t("dialog.machine_title"),
    message: t("dialog.machine_msg"),
    defaultValue: current,
  });
  if (next === null) return;
  const trimmed = String(next).trim();
  if (!trimmed) return;
  machineName = trimmed;
  const newLabel = getDeviceLabel();
  rewriteSessionDevices(oldName, oldLabel, newLabel);
  // Also rewrite host-based leftovers from this PC.
  rewriteSessionDevices(
    defaultMachineName(),
    `${defaultMachineName()} · ${APP_DISPLAY_NAME}`,
    newLabel
  );
  saveSettings();
  refreshTrayMenu();
  broadcastSettings();
  syncNow({ quiet: true }).catch(() => {});
}

function promptCredentials({ title, submitLabel }) {
  return new Promise((resolve) => {
    const promptWindow = createCenteredPromptWindow({
      width: 400,
      height: 240,
      title,
    });

    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      if (!promptWindow.isDestroyed()) promptWindow.close();
      resolve(value);
    };

    const html = `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8" />
<style>
  html,body{margin:0;height:100%;background:#161a21;color:#e8edf5;font:14px/1.4 "Segoe UI","Microsoft YaHei",sans-serif}
  body{display:flex;flex-direction:column;padding:16px;box-sizing:border-box;gap:8px;-webkit-app-region:drag;border:1px solid #2a3342}
  h1{margin:0 0 4px;font-size:15px;font-weight:700}
  label{display:grid;gap:4px;font-size:12px;color:#9aa6b8;-webkit-app-region:no-drag}
  input{width:100%;box-sizing:border-box;border:1px solid #2d3542;border-radius:8px;background:#0f1319;color:#e8edf5;padding:9px 10px;outline:none}
  input:focus{border-color:#5b8def}
  .actions{display:flex;justify-content:flex-end;gap:8px;margin-top:auto;-webkit-app-region:no-drag}
  button{border:0;border-radius:8px;padding:7px 14px;cursor:pointer;font:inherit}
  .cancel{background:#2a313c;color:#d7dde8}
  .ok{background:#3d6fd8;color:#fff}
</style></head><body>
  <h1>${title.replace(/[<>&]/g, "")}</h1>
  <label>${t("dialog.auth_username")}<input id="username" spellcheck="false" /></label>
  <label>${t("dialog.auth_password")}<input id="password" type="password" /></label>
  <div class="actions">
    <button class="cancel" id="cancel" type="button">${t("common.cancel")}</button>
    <button class="ok" id="ok" type="button">${submitLabel}</button>
  </div>
  <script>
    const { ipcRenderer } = require("electron");
    const username = document.getElementById("username");
    const password = document.getElementById("password");
    const submit = () => ipcRenderer.send("prompt:creds", {
      username: username.value,
      password: password.value
    });
    const cancel = () => ipcRenderer.send("prompt:creds", null);
    document.getElementById("ok").onclick = submit;
    document.getElementById("cancel").onclick = cancel;
    password.addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
    username.addEventListener("keydown", (e) => {
      if (e.key === "Enter") password.focus();
      if (e.key === "Escape") cancel();
    });
    username.focus();
  </script>
</body></html>`;

    const onResult = (_event, value) => {
      if (_event.sender !== promptWindow.webContents) return;
      ipcMain.removeListener("prompt:creds", onResult);
      finish(value && typeof value === "object" ? value : null);
    };
    ipcMain.on("prompt:creds", onResult);
    promptWindow.on("closed", () => {
      ipcMain.removeListener("prompt:creds", onResult);
      finish(null);
    });
    promptWindow.loadURL(
      `data:text/html;charset=utf-8,${encodeURIComponent(html)}`
    );
  });
}

async function accountLoginOrRegister(mode) {
  const creds = await promptCredentials({
    title:
      mode === "register" ? t("dialog.auth_register") : t("dialog.auth_login"),
    submitLabel:
      mode === "register"
        ? t("dialog.auth_register_btn")
        : t("dialog.auth_login_btn"),
  });
  if (!creds) return;
  const username = String(creds.username || "").trim();
  const password = String(creds.password || "");
  if (!username || password.length < 6) {
    dialog.showErrorBox(
      t("dialog.auth_need_continue"),
      t("dialog.auth_need_fields")
    );
    return;
  }
  try {
    const result =
      mode === "register"
        ? await accountApi.register(username, password)
        : await accountApi.login(username, password);
    accountToken = result.token;
    accountUsername = result.user?.username || username;
    saveSettings();
    refreshTrayMenu();
    broadcastSettings();
    await syncNow({ quiet: true });
  } catch (err) {
    dialog.showErrorBox(
      mode === "register"
        ? t("dialog.auth_fail_register")
        : t("dialog.auth_fail_login"),
      err.message || String(err)
    );
    throw err;
  }
}

function logoutAccount() {
  accountToken = "";
  accountUsername = "";
  lastSyncAt = null;
  lastPushAt = null;
  lastFullPullAt = null;
  lastServerContactAt = null;
  uploadedAttachmentShas = new Set();
  saveSettings();
  refreshTrayMenu();
  updateTrayPresentation();
  broadcastSettings();
}

function shouldFullPull() {
  if (!lastSyncAt) return true;
  if (!lastFullPullAt) return true;
  const t = new Date(lastFullPullAt).getTime();
  if (!Number.isFinite(t)) return true;
  return Date.now() - t >= FULL_PULL_EVERY_MS;
}

function rememberUploadedAttachment(sha256) {
  const hash = String(sha256 || "")
    .trim()
    .toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(hash)) return;
  if (uploadedAttachmentShas.has(hash)) return;
  uploadedAttachmentShas.add(hash);
  if (uploadedAttachmentShas.size > 20000) {
    uploadedAttachmentShas = new Set([...uploadedAttachmentShas].slice(-15000));
  }
}

function rememberAttachmentsFromSessions(sessions) {
  for (const session of sessions || []) {
    for (const att of normalizeAttachments(session.attachments)) {
      rememberUploadedAttachment(att.sha256);
    }
  }
}

function formatLastSyncLabel() {
  if (!lastSyncAt) {
    return `${t("settings.last_sync_prefix")}${t("settings.last_sync_never")}`;
  }
  const d = new Date(lastSyncAt);
  if (Number.isNaN(d.getTime())) {
    return `${t("settings.last_sync_prefix")}${t("common.dash")}`;
  }
  const p = (n) => String(n).padStart(2, "0");
  return `${t("settings.last_sync_prefix")}${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function ensureLocalMcp() {
  if (localMcp) return localMcp;
  localMcp = createLocalMcpServer({
    port: mcpPort,
    getSessions: () => visibleSessions(loadSessions()),
    getToken: () => mcpToken,
    getInfo: () => ({
      app: APP_DISPLAY_NAME,
      machineName: machineName || defaultMachineName(),
      deviceLabel: getDeviceLabel(),
      dataDir: getDataDir(),
      accountUsername: accountUsername || "",
      syncApiBase: syncApiBase || DEFAULT_API_BASE,
    }),
  });
  return localMcp;
}

async function syncLocalMcpServer() {
  const mcp = ensureLocalMcp();
  if (!mcpEnabled) {
    await mcp.stop();
    mcpLastError = "";
    return mcp.status();
  }
  try {
    await mcp.start(mcpPort);
    mcpLastError = "";
  } catch (err) {
    mcpLastError = err?.message || String(err);
    try {
      await mcp.stop();
    } catch {
      // ignore
    }
    throw err;
  }
  return mcp.status();
}

function getSettingsPayload() {
  const mcpStatus = localMcp ? localMcp.status() : { running: false, port: mcpPort, url: "" };
  return {
    syncApiBase: syncApiBase || DEFAULT_API_BASE,
    machineName: machineName || defaultMachineName(),
    dataDir: getDataDir(),
    accountUsername,
    lastSyncAt,
    lastSyncLabel: formatLastSyncLabel(),
    mcpEnabled,
    mcpPort,
    mcpHasToken: Boolean(mcpToken),
    mcpTokenPreview: mcpToken ? `${mcpToken.slice(0, 8)}…` : "",
    mcpRunning: Boolean(mcpStatus.running),
    mcpLastError,
    locale: appLocale || "en",
    mcpUrl: mcpStatus.url || `http://127.0.0.1:${mcpPort}/mcp`,
    tickSoundEnabled,
    alertCueEnabled,
  };
}

function broadcastSettings() {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.webContents.send("settings:changed", getSettingsPayload());
  }
}

function broadcastLocale() {
  const locale = appLocale || "en";
  setLocale(locale);
  for (const win of [mainWindow, statsWindow, settingsWindow, aboutWindow]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send("app:locale", locale);
    }
  }
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.webContents.send("settings:changed", getSettingsPayload());
  }
  if (aboutWindow && !aboutWindow.isDestroyed()) {
    aboutWindow.webContents.send("about:locale", locale);
  }
  refreshTrayMenu();
}

async function pushLocalSessions() {
  if (!accountToken) return { pushed: 0 };
  const sessions = loadSessions().map((s) => ({
    ...s,
    updatedAt: s.updatedAt || s.endedAt || s.startedAt || new Date().toISOString(),
  }));
  const dirty = selectSessionsToPush(sessions, lastPushAt);
  if (!dirty.length) return { pushed: 0 };

  for (const session of dirty) {
    for (const att of normalizeAttachments(session.attachments)) {
      await uploadAttachmentIfLoggedIn(att);
    }
  }
  await accountApi.push(dirty);
  const advanced = maxSessionStamp(dirty);
  if (advanced && (!lastPushAt || advanced > lastPushAt)) {
    lastPushAt = advanced;
  }
  saveSettings();
  return { pushed: dirty.length };
}

async function pullRemoteSessions({ full = false } = {}) {
  if (!accountToken) return { remoteRestart: false };
  const localBefore = loadSessions();
  // Incremental pull includes tombstones (deleted=1). Full pull from the
  // current server only returns live rows — prefer since so peer deletes stick.
  // Periodically force full=true: incremental cursors can permanently skip
  // rows written in the SELECT→serverTime race, or never seen by this device.
  const since = !full && lastSyncAt ? lastSyncAt : null;
  const payload = await accountApi.pull(since || undefined);
  const incoming = payload.sessions || [];
  // Only peer devices force a live-timer restart. Same-device / overlapping
  // local draft must NOT restart — that was resetting「第N轮」every sync.
  const foreignRecent = findRecentForeignSessions(localBefore, incoming, {
    myDevice: getDeviceLabel(),
    windowMs: 15 * 60 * 1000,
  });
  const merged = mergeSessions(localBefore, incoming);
  const adjacent = mergeAdjacentIdenticalSessions(merged);
  saveSessions(adjacent.sessions);
  broadcastSessions(adjacent.sessions);
  lastSyncAt = payload.serverTime || new Date().toISOString();
  if (full || !since) {
    lastFullPullAt = lastSyncAt;
  }
  // Remote rows (and their attachment shas) are already on the server.
  rememberAttachmentsFromSessions(incoming);
  saveSettings();
  ensureAttachmentsCached(adjacent.sessions).catch(() => {});

  if (foreignRecent.length > 0) {
    clearDraft();
    sendToRenderer("countdown:restart-from-remote", {
      count: foreignRecent.length,
      devices: [
        ...new Set(
          foreignRecent
            .map((s) => String(s.device || "").trim())
            .filter(Boolean)
        ),
      ],
    });
    return { remoteRestart: true };
  }

  // Same-device / overlapping history: recount 「第N轮」 from the newest record.
  const rebased = rebaseDraftAgainstSessions(adjacent.sessions);
  if (rebased) {
    sendToRenderer("countdown:rebase-draft", rebased);
  }
  return { remoteRestart: false };
}

/** Serialize sync so overlapping pull/push cannot revive tombstones or flicker rows. */
let syncMutex = Promise.resolve();

async function syncTagsCatalog() {
  if (!accountToken) return;
  const remote = await accountApi.getTagsCatalog();
  const remoteCatalog = normalizeCatalog(remote?.catalog);
  const local = loadTagsCatalog();
  // Union by path: keep local tree, ensure all remote paths exist.
  const remotePaths = catalogPaths(remoteCatalog);
  const localPaths = catalogPaths(local);
  const allPaths = [...new Set([...localPaths, ...remotePaths])];
  // Prefer remote structure when ids overlap; then ensure missing paths.
  let merged = ensureCatalogPaths(remoteCatalog.length ? remoteCatalog : local, allPaths);
  merged = ensureCatalogPaths(merged, localPaths);
  saveTagsCatalog(merged);
  await accountApi.putTagsCatalog(merged);
}

async function syncNow({
  quiet = true,
  preferPushFirst = false,
  fullPull = false,
} = {}) {
  if (!accountToken) {
    if (!quiet) {
      dialog.showMessageBox({
        type: "info",
        title: t("dialog.sync_need_login_title"),
        message: t("dialog.sync_need_login_msg"),
        buttons: [t("common.ok")],
      });
    }
    return;
  }

  const run = async () => {
    const doFull = Boolean(fullPull) || shouldFullPull();
    if (preferPushFirst) {
      // Local edit/add: publish first so the next pull cannot replay an older
      // cloud copy and make the new row vanish for a few seconds.
      await pushLocalSessions();
      await pullRemoteSessions({ full: doFull });
      // Second pass only sends rows dirtied by merge / adjacent collapse.
      await pushLocalSessions();
    } else {
      await pullRemoteSessions({ full: doFull });
      await pushLocalSessions();
    }
    try {
      await syncTagsCatalog();
    } catch {
      /* catalog sync is best-effort */
    }
    // Keep lastSyncAt from pull (serverTime). Do not overwrite with client clock.
    saveSettings();
    refreshTrayMenu();
    broadcastSettings();
    if (!quiet) {
      dialog.showMessageBox({
        type: "info",
        title: t("dialog.sync_ok_title"),
        message: t("dialog.sync_ok_msg"),
        detail: syncApiBase || TIMELINE_URL,
        buttons: [t("common.ok")],
      });
    }
  };

  const pending = syncMutex.then(run, run);
  syncMutex = pending.catch(() => {});
  try {
    await pending;
  } catch (err) {
    if (!quiet) {
      dialog.showErrorBox(t("dialog.sync_fail"), err.message || String(err));
    }
    throw err;
  }
}

function startSyncTimer() {
  if (syncTimer) clearInterval(syncTimer);
  // Poll often enough that peer notes can restart local timing before overlap grows.
  syncTimer = setInterval(() => {
    syncNow({ quiet: true }).catch(() => {});
  }, 30 * 1000);
}

function getStatsPrefsPayload() {
  return {
    alwaysOnTop: statsPrefs.alwaysOnTop,
    locked: statsPrefs.locked,
    opacity: statsPrefs.opacity,
    mini: statsPrefs.mini,
    showDevice: statsPrefs.showDevice,
  };
}

function getMiniBounds() {
  const display = screen.getPrimaryDisplay();
  const { x: workX, y: workY, width, height } = display.workArea;
  return {
    width: STATS_MINI_WIDTH,
    height: STATS_MINI_HEIGHT,
    x: workX + width - STATS_MINI_WIDTH - 16,
    y: workY + height - STATS_MINI_HEIGHT - 16,
  };
}

/**
 * Shared topmost level for countdown + history.
 * pop-up-menu stays above normal apps but remains capturable by Win+Shift+S /
 * Snipping Tool. screen-saver sits above the snip overlay and often won't capture.
 */
const PIN_LEVEL = "pop-up-menu";
/** Delay blur re-pin so a quick screenshot gesture can finish first. */
const PIN_AFTER_BLUR_MS = 1600;

let mainPinTimer = null;
let statsPinTimer = null;

function clearMainPinTimer() {
  if (!mainPinTimer) return;
  clearTimeout(mainPinTimer);
  mainPinTimer = null;
}

function clearStatsPinTimer() {
  if (!statsPinTimer) return;
  clearTimeout(statsPinTimer);
  statsPinTimer = null;
}

function pinMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.setAlwaysOnTop(true, PIN_LEVEL);
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  mainWindow.setSkipTaskbar(true);
  // Main's SetWindowPos can demote other always-on-top windows on Windows;
  // re-assert the stats pin in the same turn.
  pinStatsWindow();
}

/** Re-assert history window topmost when prefs say so. */
function pinStatsWindow() {
  if (!statsWindow || statsWindow.isDestroyed()) return;
  if (!statsPrefs.alwaysOnTop) {
    statsWindow.setAlwaysOnTop(false);
    return;
  }
  statsWindow.setAlwaysOnTop(true, PIN_LEVEL);
  statsWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
}

function schedulePinMainWindow(delayMs = 0) {
  clearMainPinTimer();
  mainPinTimer = setTimeout(() => {
    mainPinTimer = null;
    pinMainWindow();
  }, delayMs);
}

function schedulePinStatsWindow(delayMs = 0) {
  clearStatsPinTimer();
  if (!statsPrefs.alwaysOnTop) return;
  statsPinTimer = setTimeout(() => {
    statsPinTimer = null;
    pinStatsWindow();
  }, delayMs);
}

function applyStatsWindowPrefs() {
  if (!statsWindow || statsWindow.isDestroyed()) return;

  if (statsPrefs.alwaysOnTop) {
    pinStatsWindow();
  } else {
    statsWindow.setAlwaysOnTop(false);
  }
  statsWindow.setOpacity(statsPrefs.opacity);
  statsWindow.setMovable(!statsPrefs.locked);
  statsWindow.setResizable(!statsPrefs.mini);
  statsWindow.webContents.send("stats:prefs", getStatsPrefsPayload());
}

/** Shared Cut/Copy/Paste menu for editable fields across all windows. */
function attachEditContextMenu(win) {
  if (!win || win.isDestroyed()) return;
  win.webContents.on("context-menu", (event, params) => {
    event.preventDefault();
    if (win.isDestroyed()) return;
    const editable = Boolean(params.isEditable);
    const hasSelection = Boolean(params.selectionText);
    if (!editable && !hasSelection) return;

    const template = editable
      ? [
          { role: "undo", enabled: Boolean(params.editFlags?.canUndo) },
          { role: "redo", enabled: Boolean(params.editFlags?.canRedo) },
          { type: "separator" },
          { role: "cut", enabled: Boolean(params.editFlags?.canCut) },
          { role: "copy", enabled: Boolean(params.editFlags?.canCopy) },
          { role: "paste", enabled: Boolean(params.editFlags?.canPaste) },
          { role: "delete", enabled: Boolean(params.editFlags?.canDelete) },
          { type: "separator" },
          { role: "selectAll", enabled: Boolean(params.editFlags?.canSelectAll) },
        ]
      : [{ role: "copy", enabled: Boolean(params.editFlags?.canCopy) }];

    Menu.buildFromTemplate(template).popup({ window: win });
  });
}

function sessionsFingerprint(sessions) {
  if (!Array.isArray(sessions)) return "";
  return sessions
    .map(
      (s) =>
        `${s.id}|${s.updatedAt || ""}|${s.note || ""}|${String(s.details || "").length}|${
          Array.isArray(s.attachments) ? s.attachments.length : 0
        }|${s.minutes || 0}|${s.deleted ? 1 : 0}|${s.isPrivate ? 1 : 0}`
    )
    .join(";");
}

function guessMimeFromName(name) {
  const ext = path.extname(String(name || "")).toLowerCase();
  const map = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".bmp": "image/bmp",
    ".svg": "image/svg+xml",
    ".pdf": "application/pdf",
    ".txt": "text/plain",
    ".md": "text/plain",
    ".zip": "application/zip",
  };
  return map[ext] || "application/octet-stream";
}

function isImageMime(mime, name) {
  if (String(mime || "").startsWith("image/")) return true;
  return /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(String(name || ""));
}

/** Display name like 2026-12-02-16-08.png for images. */
function timestampAttachmentName(mime, originalName) {
  const now = new Date();
  const p = (n) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(
    now.getDate()
  )}-${p(now.getHours())}-${p(now.getMinutes())}`;
  let ext = path.extname(String(originalName || "")).toLowerCase();
  const mimeStr = String(mime || "").toLowerCase();
  if (!ext || ext === ".bin" || ext === ".tmp") {
    if (mimeStr.includes("png")) ext = ".png";
    else if (mimeStr.includes("jpeg") || mimeStr.includes("jpg")) ext = ".jpg";
    else if (mimeStr.includes("gif")) ext = ".gif";
    else if (mimeStr.includes("webp")) ext = ".webp";
    else if (mimeStr.includes("bmp")) ext = ".bmp";
    else if (mimeStr.includes("svg")) ext = ".svg";
    else ext = ".png";
  }
  return `${stamp}${ext}`;
}

function storeAttachmentBuffer(buffer, { name, mime } = {}) {
  if (!Buffer.isBuffer(buffer) || buffer.length <= 0) {
    throw new Error("Invalid attachment");
  }
  if (buffer.length > ATTACHMENT_MAX_BYTES) {
    throw new Error("Attachment too large (max 10MB)");
  }
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
  const dest = attachmentLocalPath(sha256);
  if (!fs.existsSync(dest)) {
    fs.writeFileSync(dest, buffer);
  }
  const resolvedMime = String(mime || guessMimeFromName(name)).slice(0, 120);
  const displayName = isImageMime(resolvedMime, name)
    ? timestampAttachmentName(resolvedMime, name)
    : String(name || "file").slice(0, 255);
  return {
    id: sha256.slice(0, 12),
    name: displayName,
    mime: resolvedMime,
    size: buffer.length,
    sha256,
    createdAt: new Date().toISOString(),
  };
}

async function uploadAttachmentIfLoggedIn(meta) {
  if (!accountToken || !meta?.sha256) return meta;
  const sha = String(meta.sha256)
    .trim()
    .toLowerCase();
  if (uploadedAttachmentShas.has(sha)) return meta;

  const localPath = attachmentLocalPath(sha);
  if (!fs.existsSync(localPath)) return meta;

  try {
    // Skip POST when the blob is already on the server.
    const exists = await accountApi.attachmentExists(sha);
    if (exists) {
      rememberUploadedAttachment(sha);
      saveSettings();
      return meta;
    }
  } catch {
    // HEAD failed (offline / older server) — fall through to upload.
  }

  try {
    const buffer = fs.readFileSync(localPath);
    const result = await accountApi.uploadAttachment(buffer, {
      name: meta.name,
      mime: meta.mime,
    });
    rememberUploadedAttachment(sha);
    saveSettings();
    return result?.attachment || meta;
  } catch {
    return meta;
  }
}

async function ensureAttachmentsCached(sessions) {
  if (!accountToken) return;
  const missing = [];
  for (const session of sessions || []) {
    for (const att of normalizeAttachments(session.attachments)) {
      if (!fs.existsSync(attachmentLocalPath(att.sha256))) {
        missing.push(att);
      }
    }
  }
  for (const att of missing) {
    try {
      const buffer = await accountApi.downloadAttachment(att.sha256, att.name);
      fs.writeFileSync(attachmentLocalPath(att.sha256), buffer);
    } catch {
      // Offline or remote missing — ignore.
    }
  }
}

let lastBroadcastFingerprint = "";

function broadcastSessions(sessions, { force = false } = {}) {
  if (!statsWindow || statsWindow.isDestroyed()) return;
  const visible = visibleSessions(sessions);
  const fp = sessionsFingerprint(visible);
  if (!force && fp === lastBroadcastFingerprint) return;
  lastBroadcastFingerprint = fp;
  statsWindow.webContents.send("stats:data", visible);
}

function rememberStatsBounds() {
  if (!statsWindow || statsWindow.isDestroyed()) return;
  if (statsPrefs.locked) return;

  const bounds = statsWindow.getBounds();
  if (statsPrefs.mini) {
    statsPrefs.miniX = bounds.x;
    statsPrefs.miniY = bounds.y;
  } else {
    statsPrefs.x = bounds.x;
    statsPrefs.y = bounds.y;
    statsPrefs.width = bounds.width;
    statsPrefs.height = bounds.height;
    statsPrefs.normalX = bounds.x;
    statsPrefs.normalY = bounds.y;
    statsPrefs.normalWidth = bounds.width;
    statsPrefs.normalHeight = bounds.height;
  }
  saveSettings();
}

function applyMiniLayout(enteringMini) {
  if (!statsWindow || statsWindow.isDestroyed()) return;

  if (enteringMini) {
    const current = statsWindow.getBounds();
    statsPrefs.normalX = current.x;
    statsPrefs.normalY = current.y;
    statsPrefs.normalWidth = current.width;
    statsPrefs.normalHeight = current.height;
    const miniBounds = getMiniBounds();
    const hasMiniPos =
      typeof statsPrefs.miniX === "number" &&
      typeof statsPrefs.miniY === "number";
    statsWindow.setBounds(
      {
        width: miniBounds.width,
        height: miniBounds.height,
        x: hasMiniPos ? statsPrefs.miniX : miniBounds.x,
        y: hasMiniPos ? statsPrefs.miniY : miniBounds.y,
      },
      false
    );
  } else {
    const display = screen.getPrimaryDisplay();
    const { x: workX, y: workY, width, height } = display.workArea;
    const restoreWidth = statsPrefs.normalWidth || STATS_WIDTH;
    const restoreHeight = statsPrefs.normalHeight || STATS_HEIGHT;
    const hasNormal =
      typeof statsPrefs.normalX === "number" &&
      typeof statsPrefs.normalY === "number";
    statsWindow.setBounds(
      {
        width: restoreWidth,
        height: restoreHeight,
        x: hasNormal
          ? statsPrefs.normalX
          : workX + Math.round((width - restoreWidth) / 2),
        y: hasNormal
          ? statsPrefs.normalY
          : workY + Math.round((height - restoreHeight) / 2),
      },
      false
    );
  }

  // setBounds can drop Z-order on Windows; restore pin if still enabled.
  pinStatsWindow();
}

function minutesFromRange(startedAt, endedAt, fallback = 0) {
  const start = startedAt ? new Date(startedAt).getTime() : NaN;
  const end = endedAt ? new Date(endedAt).getTime() : NaN;
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
    return Math.max(0, Number(fallback) || 0);
  }
  return Math.round(((end - start) / 60_000) * 10) / 10;
}

function loadSessions() {
  const data = readJson(SESSIONS_PATH(), []);
  return Array.isArray(data) ? data : [];
}

function saveSessions(sessions) {
  writeJson(SESSIONS_PATH(), sessions);
}

// Same-title rows that look continuous in the HH:mm UI may still be minutes
// apart in ISO time. Generous slack keeps "rename to same title → merge" reliable.
const ADJACENT_MERGE_MS = 30 * 60 * 1000;

/**
 * Normalize a note for storage / merge comparison.
 * Contenteditable edits often leave a leading「未命名」when the user types
 * after the default title — strip that so same activity names can merge.
 */
function normalizeNoteTitle(note) {
  let n = String(note || "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\r\n/g, "\n")
    .trim();
  n = n.replace(/[\s\u3000]+/g, " ").trim();
  // "未命名重新成了软件。" → "重新成了软件。"
  n = n.replace(/^(未命名|Untitled)\s*/i, "").trim();
  if (!n) return "";
  return n;
}

function noteMergeKey(note) {
  let n = normalizeNoteTitle(note);
  if (!n || n === "未命名" || n === "Untitled") return "";
  // Trailing sentence punctuation should not block a merge.
  n = n.replace(/[。．.!?！？…]+$/g, "");
  return n;
}

const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;
const DETAILS_MAX_CHARS = 50_000;

function normalizeDetails(text) {
  return String(text || "").slice(0, DETAILS_MAX_CHARS);
}

function normalizeAttachments(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    const sha256 = String(raw.sha256 || "")
      .trim()
      .toLowerCase();
    const id = String(raw.id || sha256 || "").trim();
    if (!sha256 || !/^[a-f0-9]{64}$/.test(sha256)) continue;
    if (seen.has(sha256)) continue;
    seen.add(sha256);
    out.push({
      id: id || sha256,
      name: String(raw.name || "file").slice(0, 255),
      mime: String(raw.mime || "application/octet-stream").slice(0, 120),
      size: Math.max(0, Number(raw.size) || 0),
      sha256,
      createdAt: String(raw.createdAt || new Date().toISOString()),
    });
  }
  return out.slice(0, 40);
}

function sessionHasBlogContent(session) {
  if (!session) return false;
  if (String(session.details || "").trim()) return true;
  return (
    Array.isArray(session.attachments) && session.attachments.length > 0
  );
}

/** Prefer non-empty details; if both differ, keep both (joined). */
function mergeDetailsPreferPresent(a, b) {
  const da = String(a || "").trim();
  const db = String(b || "").trim();
  if (!da) return normalizeDetails(db);
  if (!db) return normalizeDetails(da);
  if (da === db) return normalizeDetails(da);
  return normalizeDetails(`${da}\n${db}`);
}

function mergeAttachmentLists(a, b) {
  return normalizeAttachments([
    ...(Array.isArray(a) ? a : []),
    ...(Array.isArray(b) ? b : []),
  ]);
}

function sessionRangeMs(session) {
  const start = new Date(session.startedAt || session.endedAt || 0).getTime();
  const end = new Date(session.endedAt || session.startedAt || 0).getTime();
  return {
    start: Number.isNaN(start) ? 0 : start,
    end: Number.isNaN(end) ? 0 : end,
  };
}

/** True when ranges overlap or touch within slack (includes containment). */
function rangesOverlapOrTouch(aStart, aEnd, bStart, bEnd, slack = ADJACENT_MERGE_MS) {
  const a0 = Math.min(aStart, aEnd);
  const a1 = Math.max(aStart, aEnd);
  const b0 = Math.min(bStart, bEnd);
  const b1 = Math.max(bStart, bEnd);
  return a0 <= b1 + slack && b0 <= a1 + slack;
}

function isDeletedSession(session) {
  return Boolean(session?.deleted);
}

function visibleSessions(sessions) {
  return (Array.isArray(sessions) ? sessions : []).filter(
    (s) => s && !isDeletedSession(s)
  );
}

function makeDeleteTombstone(session, stamp) {
  return {
    id: session.id,
    note: session.note || "",
    details: "",
    attachments: [],
    rounds: 0,
    minutes: 0,
    device: session.device || "",
    startedAt: session.startedAt || null,
    endedAt: session.endedAt || null,
    updatedAt: stamp,
    deleted: true,
  };
}

/**
 * Same title + near/overlapping in time → one row.
 * Range = earliest start … latest end (minutes follow that span).
 * Absorbed rows become deleted tombstones so cloud sync can drop them too.
 *
 * Group-by-title then linear sweep — O(n log n). The old nested while×scan
 * was O(n²+) and froze the app with ~10k imported sessions.
 */
function mergeAdjacentIdenticalSessions(sessions) {
  if (!Array.isArray(sessions) || sessions.length < 2) {
    return { sessions: sessions || [], changed: false };
  }

  const priorTombs = sessions.filter((s) => s?.id && isDeletedSession(s));
  const live = sessions.filter((s) => s?.id && !isDeletedSession(s));
  if (live.length < 2) {
    return { sessions: sessions || [], changed: false };
  }

  const byId = new Map(live.map((s) => [s.id, s]));
  const absorbed = new Set();
  const kept = [];
  let changed = false;
  const stamp = new Date().toISOString();

  const groups = new Map();
  for (const seed of live) {
    const key = noteMergeKey(seed.note);
    if (!key) {
      kept.push({
        ...seed,
        note: normalizeNoteTitle(seed.note) || seed.note || t("common.unnamed"),
        deleted: false,
      });
      continue;
    }
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(seed);
  }

  for (const [, group] of groups) {
    group.sort((a, b) => {
      const ra = sessionRangeMs(a);
      const rb = sessionRangeMs(b);
      if (ra.start !== rb.start) return ra.start - rb.start;
      return ra.end - rb.end;
    });

    let cur = null;
    let curStart = 0;
    let curEnd = 0;

    const flush = () => {
      if (cur) kept.push(cur);
      cur = null;
    };

    for (const other of group) {
      if (!other || absorbed.has(other.id)) continue;
      const { start: oStart, end: oEnd } = sessionRangeMs(other);
      if (!cur) {
        cur = {
          ...other,
          note: normalizeNoteTitle(other.note) || other.note || t("common.unnamed"),
          deleted: false,
        };
        curStart = oStart;
        curEnd = oEnd;
        continue;
      }

      if (!rangesOverlapOrTouch(curStart, curEnd, oStart, oEnd)) {
        flush();
        cur = {
          ...other,
          note: normalizeNoteTitle(other.note) || other.note || t("common.unnamed"),
          deleted: false,
        };
        curStart = oStart;
        curEnd = oEnd;
        continue;
      }

      const newStart = Math.min(curStart, oStart);
      const newEnd = Math.max(curEnd, oEnd);
      const startedAt = new Date(newStart).toISOString();
      const endedAt = new Date(newEnd).toISOString();
      const curRounds = Math.max(0, Number(cur.rounds) || 0);
      const otherRounds = Math.max(0, Number(other.rounds) || 0);
      const interiorOverlap = Math.min(curEnd, oEnd) > Math.max(curStart, oStart);
      const noteA = normalizeNoteTitle(cur.note);
      const noteB = normalizeNoteTitle(other.note);
      cur = {
        ...cur,
        note: noteA || noteB || cur.note || other.note || "",
        details: mergeDetailsPreferPresent(cur.details, other.details),
        attachments: mergeAttachmentLists(cur.attachments, other.attachments),
        startedAt,
        endedAt,
        minutes: minutesFromRange(startedAt, endedAt, 0),
        rounds: interiorOverlap
          ? Math.max(curRounds, otherRounds)
          : curRounds + otherRounds,
        device: String(cur.device || other.device || "").trim(),
        updatedAt: stamp,
        deleted: false,
        isPrivate: Boolean(cur.isPrivate || other.isPrivate),
      };
      absorbed.add(other.id);
      curStart = newStart;
      curEnd = newEnd;
      changed = true;
    }
    flush();
  }

  kept.sort((a, b) => {
    const ta = sessionRangeMs(a).end;
    const tb = sessionRangeMs(b).end;
    return tb - ta;
  });

  const tombById = new Map();
  for (const tomb of priorTombs) {
    tombById.set(tomb.id, tomb);
  }
  for (const id of absorbed) {
    const raw = byId.get(id);
    if (!raw) continue;
    tombById.set(id, makeDeleteTombstone(raw, stamp));
  }

  for (const row of kept) {
    tombById.delete(row.id);
  }

  return {
    sessions: [...kept, ...tombById.values()],
    changed,
  };
}

/** Recompute minutes from start/end so history matches the time range. */
function repairSessionDurations() {
  const sessions = loadSessions();
  if (!sessions.length) return sessions;
  const now = new Date().toISOString();
  let changed = false;
  const next = sessions.map((raw) => {
    const startedAt = raw.startedAt || null;
    const endedAt = raw.endedAt || raw.updatedAt || null;
    const minutes = minutesFromRange(startedAt, endedAt, raw.minutes);
    const prev = Math.round((Number(raw.minutes) || 0) * 10) / 10;
    const note = normalizeNoteTitle(raw.note) || t("common.unnamed");
    const noteChanged = note !== String(raw.note || "").trim();
    const minutesChanged = Math.abs(minutes - prev) > 0.05;
    if (!noteChanged && !minutesChanged) {
      return raw;
    }
    changed = true;
    return {
      ...raw,
      note,
      minutes: minutesChanged ? minutes : prev,
      rounds: Math.max(0, Number(raw.rounds) || 0),
      updatedAt: now,
    };
  });
  const merged = mergeAdjacentIdenticalSessions(next);
  if (changed || merged.changed) {
    saveSessions(merged.sessions);
  }
  return merged.sessions;
}

function loadDraft() {
  const data = readJson(DRAFT_PATH(), null);
  return data && typeof data === "object" ? data : null;
}

function saveDraft(draft) {
  writeJson(DRAFT_PATH(), draft);
}

function clearDraft() {
  try {
    fs.unlinkSync(DRAFT_PATH());
  } catch {
    // already gone
  }
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function normalizeSession(session, existingId) {
  const device =
    typeof session.device === "string" && session.device.trim()
      ? session.device.trim()
      : getDeviceLabel();
  const startedAt = session.startedAt || null;
  const endedAt = session.endedAt || new Date().toISOString();
  const minutes = minutesFromRange(startedAt, endedAt, session.minutes);
  const extracted = extractTagsFromNote(
    normalizeNoteTitle(session.note) || String(session.note || "").trim(),
    session.tags
  );
  return {
    id: existingId || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    note: extracted.note || t("common.unnamed"),
    details: normalizeDetails(session.details),
    attachments: normalizeAttachments(session.attachments),
    tags: normalizeTagList(extracted.tags),
    rounds: Math.max(0, Number(session.rounds) || 0),
    minutes,
    device,
    startedAt,
    endedAt,
    updatedAt: session.updatedAt || endedAt,
    deleted: Boolean(session.deleted),
    isPrivate: Boolean(session.isPrivate),
  };
}

function loadTagsCatalog() {
  return normalizeCatalog(readJson(TAGS_CATALOG_PATH(), []));
}

function saveTagsCatalog(nodes) {
  const catalog = normalizeCatalog(nodes);
  writeJson(TAGS_CATALOG_PATH(), catalog);
  return catalog;
}

function absorbTagsIntoCatalog(tags) {
  const current = loadTagsCatalog();
  const next = ensureCatalogPaths(current, tags);
  if (JSON.stringify(current) !== JSON.stringify(next)) {
    saveTagsCatalog(next);
  }
  return loadTagsCatalog();
}

function applyCatalogAndRewriteSessions(nextCatalog) {
  const before = loadTagsCatalog();
  const after = saveTagsCatalog(nextCatalog);
  const rewrites = catalogPathRewrites(before, after);
  if (rewrites.length) {
    const sessions = loadSessions().map((s) => {
      if (s.deleted) return s;
      const tags = rewriteTagList(s.tags, rewrites);
      if (JSON.stringify(normalizeTagList(s.tags)) === JSON.stringify(tags)) {
        return s;
      }
      return {
        ...s,
        tags,
        updatedAt: new Date().toISOString(),
      };
    });
    saveSessions(sessions);
    broadcastSessions(sessions);
  }
  scheduleSync();
  return { catalog: after, paths: catalogPaths(after), rewrites };
}

function isMeaningful(session) {
  if (!session) return false;
  const minutes = minutesFromRange(
    session.startedAt,
    session.endedAt || session.updatedAt,
    session.minutes
  );
  return minutes >= 0.2;
}

function newSessionId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Parse a leading compact duration: 6m / 2h / 2h3m.
 * Returns null when the segment has no duration prefix.
 */
function parseNoteDurationPrefix(text) {
  const raw = String(text || "");
  const match = raw.match(
    /^\s*(?:(\d+)h(\d+(?:\.\d+)?)m|(\d+)h|(\d+(?:\.\d+)?)m)\s*(.*)$/i
  );
  if (!match) return null;
  let minutes = 0;
  if (match[1] != null) {
    minutes = Number(match[1]) * 60 + Number(match[2] || 0);
  } else if (match[3] != null) {
    minutes = Number(match[3]) * 60;
  } else {
    minutes = Number(match[4] || 0);
  }
  if (!Number.isFinite(minutes) || minutes < 0) return null;
  return {
    minutes: Math.round(minutes * 10) / 10,
    note: String(match[5] || "").trim(),
  };
}

/**
 * Split note by `|` when at least one segment has a duration prefix.
 * Example: "6m 吃饭|2h3m 睡觉" / "9m 吃饭|睡觉"
 */
function parseNotePipeSegments(note) {
  const text = String(note || "").trim();
  if (!text.includes("|")) return null;
  const parts = text
    .split("|")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length < 2) return null;

  const segments = parts.map((part) => {
    const parsed = parseNoteDurationPrefix(part);
    if (!parsed) return { minutes: null, note: part };
    return {
      minutes: parsed.minutes,
      note: parsed.note || t("common.unnamed"),
    };
  });

  if (!segments.some((seg) => seg.minutes != null && seg.minutes > 0)) {
    return null;
  }
  return segments;
}

/** Allocate wall minutes left-to-right; unspecified / leftover goes to last open slot. */
function allocatePipeSegmentMinutes(segments, totalMinutes) {
  const total = Math.max(0, Math.round((Number(totalMinutes) || 0) * 10) / 10);
  const allocated = segments.map(() => 0);
  let remaining = total;

  for (let i = 0; i < segments.length; i += 1) {
    if (segments[i].minutes == null) continue;
    const want = Math.max(0, Number(segments[i].minutes) || 0);
    const take = Math.min(want, remaining);
    allocated[i] = take;
    remaining = Math.round((remaining - take) * 10) / 10;
  }

  const unfixed = [];
  for (let i = 0; i < segments.length; i += 1) {
    if (segments[i].minutes == null) unfixed.push(i);
  }
  if (unfixed.length > 0) {
    const idx = unfixed[unfixed.length - 1];
    allocated[idx] = Math.round((allocated[idx] + remaining) * 10) / 10;
  } else if (remaining > 0 && segments.length > 0) {
    const last = segments.length - 1;
    allocated[last] = Math.round((allocated[last] + remaining) * 10) / 10;
  }

  return allocated;
}

/**
 * Expand one session into multiple when note uses duration|pipe syntax.
 * Always returns at least one normalized session.
 */
function expandSessionByNotePipe(session, existingId) {
  const base = normalizeSession(session, existingId || session?.id);
  const segments = parseNotePipeSegments(base.note);
  if (!segments) return [base];

  let startMs = new Date(base.startedAt || base.endedAt || 0).getTime();
  let endMs = new Date(base.endedAt || base.startedAt || 0).getTime();
  if (Number.isNaN(startMs)) startMs = Date.now();
  if (Number.isNaN(endMs) || endMs <= startMs) {
    endMs = startMs + Math.max(0, Number(base.minutes) || 0) * 60_000;
  }
  const totalMs = Math.max(0, endMs - startMs);
  const totalMinutes = minutesFromRange(
    new Date(startMs).toISOString(),
    new Date(endMs).toISOString(),
    base.minutes
  );
  const allocated = allocatePipeSegmentMinutes(segments, totalMinutes);

  const pieces = [];
  for (let i = 0; i < segments.length; i += 1) {
    const mins = allocated[i];
    if (mins < 0.2) continue;
    pieces.push({
      note: String(segments[i].note || "").trim() || t("common.unnamed"),
      minutes: mins,
    });
  }

  if (pieces.length <= 1) {
    if (pieces.length === 1) {
      return [
        normalizeSession(
          {
            ...base,
            note: pieces[0].note,
            startedAt: new Date(startMs).toISOString(),
            endedAt: new Date(endMs).toISOString(),
          },
          existingId || base.id
        ),
      ];
    }
    return [base];
  }

  const sumMins = pieces.reduce((sum, piece) => sum + piece.minutes, 0) || 1;
  const totalRounds = Math.max(0, Number(base.rounds) || 0);
  let cursor = startMs;
  let roundsLeft = totalRounds;
  const out = [];

  for (let i = 0; i < pieces.length; i += 1) {
    const isLast = i === pieces.length - 1;
    let sliceMs;
    if (isLast) {
      sliceMs = Math.max(0, endMs - cursor);
    } else {
      sliceMs = Math.round((totalMs * pieces[i].minutes) / sumMins);
      sliceMs = Math.min(sliceMs, Math.max(0, endMs - cursor));
    }
    const segStart = cursor;
    const segEnd = cursor + sliceMs;
    cursor = segEnd;

    let rounds;
    if (isLast) {
      rounds = roundsLeft;
    } else {
      rounds = Math.round((totalRounds * pieces[i].minutes) / sumMins);
      rounds = Math.max(0, Math.min(rounds, roundsLeft));
      roundsLeft -= rounds;
    }

    const id = i === 0 && (existingId || base.id) ? existingId || base.id : newSessionId();
    out.push(
      normalizeSession(
        {
          note: pieces[i].note,
          rounds,
          device: base.device,
          startedAt: new Date(segStart).toISOString(),
          endedAt: new Date(segEnd).toISOString(),
          updatedAt: base.updatedAt || new Date().toISOString(),
        },
        id
      )
    );
  }

  return out;
}

/** Resume a draft across quit only within this window; longer gaps get settled. */
const DRAFT_RESUME_MAX_MS = 12 * 60 * 60 * 1000;

function isBlankNoteText(note) {
  const n = String(note || "").trim();
  if (!n) return true;
  if (n === "未命名" || n === "Untitled") return true;
  try {
    if (n === t("common.unnamed")) return true;
  } catch {
    // i18n may not be ready in some boot paths
  }
  return false;
}

function draftHasUserContent(draft) {
  if (!draft) return false;
  if (!isBlankNoteText(draft.note)) return true;
  if (String(draft.details || "").trim()) return true;
  return Array.isArray(draft.attachments) && draft.attachments.length > 0;
}

/** Blank stubs under 1 minute stay as drafts — never permanent history. */
function shouldCommitSession(session) {
  if (!isMeaningful(session)) return false;
  if (draftHasUserContent(session)) return true;
  const minutes = minutesFromRange(
    session.startedAt,
    session.endedAt || session.updatedAt,
    session.minutes
  );
  return minutes >= 1;
}

/**
 * Promote unfinished draft into permanent history.
 * Normal quit/start resumes the draft within DRAFT_RESUME_MAX_MS instead.
 */
function promoteDraftToSession() {
  const draft = loadDraft();
  if (!shouldCommitSession(draft)) {
    clearDraft();
    return false;
  }

  const sessions = loadSessions();
  const expanded = expandSessionByNotePipe({
    ...draft,
    endedAt: draft.endedAt || draft.updatedAt || new Date().toISOString(),
  });
  sessions.unshift(...expanded);
  const merged = mergeAdjacentIdenticalSessions(sessions);
  saveSessions(merged.sessions);
  clearDraft();
  broadcastSessions(merged.sessions, { force: true });
  return true;
}

/**
 * If quit accidentally committed a tiny blank「未命名」, fold it back into
 * a live draft so relaunch continues the same clock instead of 第0轮.
 */
function reclaimDanglingShortSession() {
  if (loadDraft()) return;
  const sessions = loadSessions();
  if (!sessions.length) return;
  const latest = [...sessions].sort(
    (a, b) => sessionRangeMs(b).end - sessionRangeMs(a).end
  )[0];
  if (!latest?.id || draftHasUserContent(latest)) return;
  const endMs = sessionRangeMs(latest).end;
  // Same window as draft resume — otherwise a short blank commit older than
  // a few minutes leaves the next launch stuck at 第0/1轮 with a dead stub.
  if (!Number.isFinite(endMs) || Date.now() - endMs > DRAFT_RESUME_MAX_MS) {
    return;
  }
  const minutes = minutesFromRange(
    latest.startedAt,
    latest.endedAt,
    latest.minutes
  );
  if (minutes >= 1) return;

  const next = sessions.filter((s) => s.id !== latest.id);
  saveSessions(next);
  saveDraft({
    note: latest.note || t("common.unnamed"),
    details: normalizeDetails(latest.details),
    attachments: normalizeAttachments(latest.attachments),
    rounds: Math.max(0, Number(latest.rounds) || 0),
    minutes,
    startedAt: latest.startedAt,
    endedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  broadcastSessions(next, { force: true });
}

/**
 * Before the widget loads: drop absurdly old blank drafts, settle long-lived
 * drafts into history, and reclaim tiny blank commits so relaunch resumes.
 */
function prepareDraftForLaunch() {
  reclaimDanglingShortSession();
  // Local history may already be newer than a stale draft clock.
  rebaseDraftAgainstSessions();

  const draft = loadDraft();
  if (!draft || !draft.startedAt) {
    clearDraft();
    return;
  }
  const startMs = new Date(draft.startedAt).getTime();
  if (!Number.isFinite(startMs)) {
    clearDraft();
    return;
  }
  const elapsed = Date.now() - startMs;
  const touchMs = new Date(
    draft.updatedAt || draft.endedAt || draft.startedAt
  ).getTime();
  const stale =
    !Number.isFinite(touchMs) || Date.now() - touchMs > DRAFT_RESUME_MAX_MS;
  const tooLong = elapsed > DRAFT_RESUME_MAX_MS;
  if (!tooLong && !stale) return;

  if (draftHasUserContent(draft) && shouldCommitSession(draft)) {
    promoteDraftToSession();
  } else {
    clearDraft();
  }
}

/** True when a saved session interior-overlaps the open draft start→now. */
function draftOverlapsSessions(draft, sessions) {
  if (!draft?.startedAt) return false;
  const d0 = new Date(draft.startedAt).getTime();
  if (!Number.isFinite(d0)) return false;
  const d1 = Date.now();
  for (const session of sessions || []) {
    if (!session || session.deleted) continue;
    const { start, end } = sessionRangeMs(session);
    const s0 = Math.min(start, end);
    const s1 = Math.max(start, end);
    // Require interior overlap — mere abutment with the previous record is OK.
    if (Math.min(d1, s1) > Math.max(d0, s0)) return true;
  }
  return false;
}

/** Latest non-deleted session end (ms), or 0. */
function latestSessionEndMs(sessions = loadSessions()) {
  let latestEnd = 0;
  const now = Date.now();
  for (const session of sessions || []) {
    if (!session || session.deleted) continue;
    const { start, end } = sessionRangeMs(session);
    const s1 = Math.max(start, end);
    // Ignore absurd future ends (clock skew); allow a couple seconds of slack.
    if (Number.isFinite(s1) && s1 <= now + 2000 && s1 > latestEnd) {
      latestEnd = s1;
    }
  }
  return latestEnd;
}

function draftClockFromAnchor(anchorMs, now = Date.now(), base = null) {
  const elapsed = Math.max(0, now - anchorMs);
  const rounds = Math.floor(elapsed / 60_000);
  const minutes = Math.round((elapsed / 60_000) * 10) / 10;
  return {
    note: base?.note || t("common.unnamed"),
    details: normalizeDetails(base?.details),
    attachments: normalizeAttachments(base?.attachments),
    tags: normalizeTagList(base?.tags),
    rounds,
    minutes,
    startedAt: new Date(anchorMs).toISOString(),
    endedAt: new Date(now).toISOString(),
    updatedAt: new Date(now).toISOString(),
  };
}

/**
 * After pull/launch: keep the open draft anchored to the latest record end.
 * - No draft → seed a blank one from that end (fill the idle gap).
 * - Draft started earlier than history end → clip forward (avoid inflated rounds).
 * - Draft started later than history end → clip backward (resume from last block).
 * @returns {object|null} updated draft, or null when unchanged
 */
function rebaseDraftAgainstSessions(sessions = loadSessions()) {
  const now = Date.now();
  const latestEnd = latestSessionEndMs(sessions);
  if (!latestEnd || now - latestEnd > DRAFT_RESUME_MAX_MS) return null;

  const draft = loadDraft();
  if (!draft?.startedAt) {
    const seeded = draftClockFromAnchor(latestEnd, now);
    saveDraft(seeded);
    return seeded;
  }

  const startMs = new Date(draft.startedAt).getTime();
  if (!Number.isFinite(startMs)) return null;
  // Already flush with the timeline edge (≤1s jitter).
  if (Math.abs(startMs - latestEnd) <= 1000) return null;

  const next = draftClockFromAnchor(latestEnd, now, draft);
  saveDraft(next);
  return next;
}

function openSettingsWindow() {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.show();
    settingsWindow.focus();
    settingsWindow.webContents.send("settings:changed", getSettingsPayload());
    return;
  }

  settingsWindow = new BrowserWindow({
    width: 520,
    height: 640,
    frame: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    skipTaskbar: true,
    show: false,
    center: true,
    backgroundColor: "#0f141b",
    title: t("settings.title"),
    webPreferences: {
      preload: path.join(__dirname, "preload-settings.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  settingsWindow.setMenuBarVisibility(false);
  settingsWindow.setSkipTaskbar(true);
  settingsWindow.setAlwaysOnTop(true, "floating");
  attachEditContextMenu(settingsWindow);
  settingsWindow.loadFile("settings.html");
  settingsWindow.once("ready-to-show", () => {
    settingsWindow?.center();
    settingsWindow?.show();
  });
  settingsWindow.webContents.on("did-finish-load", () => {
    settingsWindow?.webContents.send("settings:changed", getSettingsPayload());
  });
  settingsWindow.on("closed", () => {
    settingsWindow = null;
  });
}

function openStatsWindow() {
  if (statsWindow && !statsWindow.isDestroyed()) {
    statsWindow.show();
    statsWindow.focus();
    statsWindow.webContents.send(
      "stats:data",
      visibleSessions(loadSessions())
    );
    applyStatsWindowPrefs();
    return;
  }

  const display = screen.getPrimaryDisplay();
  const { width: screenWidth, height: screenHeight } = display.workAreaSize;
  const { x: workX, y: workY } = display.workArea;
  const miniBounds = getMiniBounds();
  const width = statsPrefs.mini
    ? miniBounds.width
    : statsPrefs.width || STATS_WIDTH;
  const height = statsPrefs.mini
    ? miniBounds.height
    : statsPrefs.height || STATS_HEIGHT;
  const hasSavedPos =
    !statsPrefs.mini &&
    typeof statsPrefs.x === "number" &&
    typeof statsPrefs.y === "number";

  statsWindow = new BrowserWindow({
    width,
    height,
    x: statsPrefs.mini
      ? miniBounds.x
      : hasSavedPos
        ? statsPrefs.x
        : workX + Math.round((screenWidth - width) / 2),
    y: statsPrefs.mini
      ? miniBounds.y
      : hasSavedPos
        ? statsPrefs.y
        : workY + Math.round((screenHeight - height) / 2),
    frame: false,
    transparent: false,
    resizable: !statsPrefs.mini,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    show: false,
    autoHideMenuBar: true,
    title: t("stats.title"),
    backgroundColor: "#12161c",
    webPreferences: {
      preload: path.join(__dirname, "preload-stats.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  statsWindow.setMenuBarVisibility(false);
  statsWindow.setSkipTaskbar(true);
  attachEditContextMenu(statsWindow);
  statsWindow.loadFile("stats.html");

  statsWindow.webContents.on("did-finish-load", () => {
    lastBroadcastFingerprint = "";
    // Never paint deleted tombstones — they flash then vanish after sync.
    statsWindow?.webContents.send(
      "stats:data",
      visibleSessions(loadSessions())
    );
    applyStatsWindowPrefs();
  });

  statsWindow.once("ready-to-show", () => {
    applyStatsWindowPrefs();
    statsWindow?.show();
    // Windows sometimes ignores the first always-on-top before the window is shown.
    schedulePinStatsWindow(0);
    schedulePinStatsWindow(120);
  });

  // Immediate blur re-pin fights Win snipping tools. Delay so a capture can finish;
  // still recover if another app stole the topmost slot.
  statsWindow.on("blur", () => {
    if (!statsPrefs.alwaysOnTop) return;
    schedulePinStatsWindow(PIN_AFTER_BLUR_MS);
  });
  statsWindow.on("focus", () => {
    clearStatsPinTimer();
    pinStatsWindow();
  });
  statsWindow.on("show", () => {
    clearStatsPinTimer();
    pinStatsWindow();
  });

  statsWindow.on("moved", () => {
    rememberStatsBounds();
  });

  statsWindow.on("resized", () => {
    rememberStatsBounds();
  });

  statsWindow.on("closed", () => {
    clearStatsPinTimer();
    statsWindow = null;
  });
}

function showAboutDialog() {
  if (aboutWindow && !aboutWindow.isDestroyed()) {
    aboutWindow.show();
    aboutWindow.focus();
    return;
  }

  aboutWindow = new BrowserWindow({
    width: 440,
    height: 360,
    frame: false,
    transparent: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    center: true,
    backgroundColor: "#00000000",
    title: t("about.title"),
    webPreferences: {
      preload: path.join(__dirname, "preload-about.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  aboutWindow.setMenuBarVisibility(false);
  aboutWindow.setSkipTaskbar(true);
  aboutWindow.setAlwaysOnTop(true, "floating");
  attachEditContextMenu(aboutWindow);
  aboutWindow.loadFile("about.html");
  aboutWindow.once("ready-to-show", () => {
    aboutWindow?.center();
    aboutWindow?.show();
  });
  aboutWindow.on("closed", () => {
    aboutWindow = null;
  });
}

/** Tiny 16×16 tray-menu icons drawn as RGBA bitmaps (black for light menus). */
function makeTrayMenuIcon(draw, color = [28, 28, 28, 255]) {
  const size = 16;
  const buf = Buffer.alloc(size * size * 4, 0);
  const set = (x, y, rgba = color) => {
    const xi = Math.round(x);
    const yi = Math.round(y);
    if (xi < 0 || yi < 0 || xi >= size || yi >= size) return;
    const i = (yi * size + xi) * 4;
    buf[i] = rgba[0];
    buf[i + 1] = rgba[1];
    buf[i + 2] = rgba[2];
    buf[i + 3] = rgba[3];
  };
  const line = (x0, y0, x1, y1) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      set(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
    }
  };
  const fillRect = (x, y, w, h) => {
    for (let yy = y; yy < y + h; yy += 1) {
      for (let xx = x; xx < x + w; xx += 1) set(xx, yy);
    }
  };
  draw({ set, line, fillRect, size });
  return nativeImage.createFromBitmap(buf, { width: size, height: size });
}

const trayMenuIcons = {
  show: () =>
    makeTrayMenuIcon(({ line, fillRect }) => {
      fillRect(3, 4, 10, 8);
      line(3, 4, 13, 4);
      line(3, 12, 13, 12);
    }),
  hide: () =>
    makeTrayMenuIcon(({ line }) => {
      line(3, 4, 13, 4);
      line(3, 12, 13, 12);
      line(3, 4, 3, 12);
      line(13, 4, 13, 12);
      line(4, 8, 12, 8);
    }),
  sound: () =>
    makeTrayMenuIcon(({ line, fillRect }) => {
      // Speaker — not a checkmark (checkbox already shows ✓).
      fillRect(3, 6, 3, 4);
      line(6, 6, 9, 3);
      line(9, 3, 9, 13);
      line(9, 13, 6, 10);
      line(11, 5, 13, 4);
      line(11, 8, 13, 8);
      line(11, 11, 13, 12);
    }),
  stats: () =>
    makeTrayMenuIcon(({ fillRect }) => {
      fillRect(3, 10, 2, 3);
      fillRect(7, 6, 2, 7);
      fillRect(11, 3, 2, 10);
    }),
  settings: () =>
    makeTrayMenuIcon(({ set, size }) => {
      const cx = 7.5;
      const cy = 7.5;
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          const dx = x - cx;
          const dy = y - cy;
          const d2 = dx * dx + dy * dy;
          if (d2 >= 3.2 * 3.2 && d2 <= 5.6 * 5.6) set(x, y);
        }
      }
    }),
  reset: () =>
    makeTrayMenuIcon(({ line, set }) => {
      line(4, 4, 12, 4);
      line(12, 4, 12, 9);
      line(12, 9, 5, 9);
      set(5, 8);
      set(4, 9);
      set(5, 10);
      line(4, 12, 11, 12);
    }),
  sync: () =>
    makeTrayMenuIcon(({ line }) => {
      line(3, 6, 11, 6);
      line(11, 6, 9, 4);
      line(11, 6, 9, 8);
      line(13, 10, 5, 10);
      line(5, 10, 7, 8);
      line(5, 10, 7, 12);
    }),
  syncTime: () =>
    makeTrayMenuIcon(({ set, line, size }) => {
      const cx = 7.5;
      const cy = 7.5;
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          const dx = x - cx;
          const dy = y - cy;
          const d2 = dx * dx + dy * dy;
          if (d2 >= 5.0 * 5.0 && d2 <= 6.2 * 6.2) set(x, y);
        }
      }
      line(8, 8, 8, 4);
      line(8, 8, 11, 10);
    }),
  site: () =>
    makeTrayMenuIcon(({ line, set, size }) => {
      const cx = 7.5;
      const cy = 7.5;
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          const dx = x - cx;
          const dy = y - cy;
          const d2 = dx * dx + dy * dy;
          if (d2 >= 4.4 * 4.4 && d2 <= 5.6 * 5.6) set(x, y);
        }
      }
      line(2, 8, 13, 8);
      line(8, 2, 8, 13);
    }),
  about: () =>
    makeTrayMenuIcon(({ fillRect, set }) => {
      fillRect(7, 6, 2, 6);
      set(7, 3);
      set(8, 3);
      set(7, 4);
      set(8, 4);
    }),
  quit: () =>
    makeTrayMenuIcon(({ line }) => {
      line(4, 4, 12, 12);
      line(12, 4, 4, 12);
    }),
  account: () =>
    makeTrayMenuIcon(({ set, fillRect, size }) => {
      const cx = 7.5;
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          const dx = x - cx;
          const dy = y - 5.5;
          if (dx * dx + dy * dy <= 2.4 * 2.4) set(x, y);
        }
      }
      fillRect(4, 10, 8, 3);
    }),
};

function buildTrayMenu() {
  const icons = trayMenuIcons;
  return Menu.buildFromTemplate([
    {
      label: t("tray.show"),
      icon: icons.show(),
      click: () => {
        if (!mainWindow) return;
        mainWindow.show();
        mainWindow.focus();
        pinMainWindow();
      },
    },
    {
      label: t("tray.hide"),
      icon: icons.hide(),
      click: () => {
        mainWindow?.hide();
      },
    },
    { type: "separator" },
    {
      label: t("tray.tick"),
      icon: icons.sound(),
      type: "checkbox",
      checked: tickSoundEnabled,
      click: (item) => {
        tickSoundEnabled = item.checked;
        saveSettings();
        sendToRenderer("countdown:tick-sound", tickSoundEnabled);
        broadcastSettings();
      },
    },
    {
      label: t("tray.alert_cue"),
      icon: icons.sound(),
      type: "checkbox",
      checked: alertCueEnabled,
      click: (item) => {
        alertCueEnabled = item.checked;
        saveSettings();
        sendToRenderer("countdown:alert-cue", alertCueEnabled);
        broadcastSettings();
      },
    },
    {
      label: t("tray.stats"),
      icon: icons.stats(),
      click: () => openStatsWindow(),
    },
    {
      label: t("tray.settings"),
      icon: icons.settings(),
      click: () => openSettingsWindow(),
    },
    {
      label: t("tray.reset"),
      icon: icons.reset(),
      click: () => {
        sendToRenderer("countdown:reset");
      },
    },
    { type: "separator" },
    {
      label: accountUsername
        ? t("tray.account_user", { name: accountUsername })
        : t("tray.account_none"),
      icon: icons.account(),
      enabled: false,
    },
    {
      label: formatLastSyncLabel(),
      icon: icons.syncTime(),
      enabled: false,
    },
    ...(accountToken
      ? [
          {
            label: t("tray.sync_now"),
            icon: icons.sync(),
            click: () => {
              syncNow({ quiet: false }).catch(() => {});
            },
          },
        ]
      : []),
    {
      label: t("tray.open_site"),
      icon: icons.site(),
      click: () => {
        shell.openExternal(syncApiBase || TIMELINE_URL);
      },
    },
    { type: "separator" },
    {
      label: t("tray.about"),
      icon: icons.about(),
      click: () => {
        showAboutDialog();
      },
    },
    {
      label: t("tray.quit"),
      icon: icons.quit(),
      click: () => {
        if (mainWindow) {
          mainWindow.setClosable(true);
        }
        app.quit();
      },
    },
  ]);
}

function refreshTrayMenu() {
  if (tray) {
    tray.setContextMenu(buildTrayMenu());
  }
}

function createWindow() {
  const display = screen.getPrimaryDisplay();
  const { width: screenWidth } = display.workAreaSize;
  const { x: workX, y: workY } = display.workArea;

  mainWindow = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT_BASE,
    x: workX + screenWidth - WINDOW_WIDTH - 24,
    y: workY + 24,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    thickFrame: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.setBackgroundColor("#00000000");
  pinMainWindow();
  mainWindow.setClosable(false);

  mainWindow.loadFile("index.html");
  // Main countdown HUD: never show a context menu (web or Windows system menu).
  mainWindow.webContents.on("context-menu", (event) => {
    event.preventDefault();
  });
  mainWindow.on("system-context-menu", (event) => {
    event.preventDefault();
  });
  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (input.type === "mouseDown" && input.button === "right") {
      event.preventDefault();
    }
  });
  if (process.platform === "win32" && typeof mainWindow.hookWindowMessage === "function") {
    // WM_CONTEXTMENU / WM_RBUTTONUP / WM_NCRBUTTON* — swallow native shell menu.
    const swallow = () => Buffer.alloc(4);
    mainWindow.hookWindowMessage(0x007b, swallow); // WM_CONTEXTMENU
    mainWindow.hookWindowMessage(0x0204, swallow); // WM_RBUTTONDOWN
    mainWindow.hookWindowMessage(0x0205, swallow); // WM_RBUTTONUP
    mainWindow.hookWindowMessage(0x00a4, swallow); // WM_NCRBUTTONDOWN
    mainWindow.hookWindowMessage(0x00a5, swallow); // WM_NCRBUTTONUP
  }

  mainWindow.webContents.on("did-finish-load", () => {
    sendToRenderer("countdown:tick-sound", tickSoundEnabled);
    sendToRenderer("countdown:alert-cue", alertCueEnabled);
  });

  mainWindow.once("ready-to-show", () => {
    pinMainWindow();
    mainWindow?.show();
  });

  // Delayed blur re-pin: instant re-assert jumps above Snipping Tool / Win+Shift+S
  // and the small window then "can't be captured". Recover after the gesture.
  mainWindow.on("blur", () => {
    schedulePinMainWindow(PIN_AFTER_BLUR_MS);
  });
  mainWindow.on("focus", () => {
    clearMainPinTimer();
    pinMainWindow();
  });
  mainWindow.on("show", () => {
    clearMainPinTimer();
    pinMainWindow();
  });

  mainWindow.on("closed", () => {
    clearMainPinTimer();
    mainWindow = null;
  });
}

function markServerContact() {
  lastServerContactAt = Date.now();
  updateTrayPresentation();
}

function formatContactAge(msAgo) {
  if (!Number.isFinite(msAgo) || msAgo < 0) {
    return t("tray.contact_never");
  }
  const sec = Math.floor(msAgo / 1000);
  if (sec < 60) return t("tray.contact_line", { ago: t("tray.contact_seconds", { n: sec }) });
  const min = Math.floor(sec / 60);
  if (min < 60) return t("tray.contact_line", { ago: t("tray.contact_minutes", { n: min }) });
  const hours = Math.floor(min / 60);
  return t("tray.contact_line", { ago: t("tray.contact_hours", { n: hours }) });
}

function isTrayContactStale() {
  if (!accountToken) return false;
  if (lastServerContactAt == null) return true;
  return Date.now() - lastServerContactAt >= TRAY_STALE_CONTACT_MS;
}

/** Recolor bright cyan/teal tray pixels toward red for stale contact. */
function recolorTrayIconRed(src) {
  if (!src || src.isEmpty()) return src;
  const size = src.getSize();
  const { width, height } = size;
  const buf = Buffer.from(src.toBitmap());
  // Electron bitmap is BGRA on Windows/macOS.
  for (let i = 0; i + 3 < buf.length; i += 4) {
    const b = buf[i];
    const g = buf[i + 1];
    const r = buf[i + 2];
    const a = buf[i + 3];
    if (a < 8) continue;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    // Keep near-black / near-white; retint cyan-ish glow (g+b high, r lower).
    if (max < 40) continue;
    if (r > 200 && g > 200 && b > 200) continue;
    if (g + b > r + 30) {
      const glow = Math.min(255, Math.round((g + b) / 2));
      buf[i] = Math.round(glow * 0.25); // B
      buf[i + 1] = Math.round(glow * 0.3); // G
      buf[i + 2] = glow; // R
    }
  }
  return nativeImage.createFromBitmap(buf, { width, height });
}

function loadTrayIcons() {
  const iconPath = path.join(__dirname, "assets", "tray.png");
  let icon = nativeImage.createFromPath(iconPath);
  if (icon.isEmpty()) {
    icon = nativeImage.createEmpty();
  }
  icon = icon.resize({ width: 16, height: 16 });
  if (process.platform === "darwin") {
    // Template images can't be recolored meaningfully; use normal icons.
    icon.setTemplateImage(false);
  }
  trayIconOk = icon;
  trayIconStale = recolorTrayIconRed(icon);
}

function updateTrayPresentation() {
  if (!tray) return;
  const label = lastTrayCountdownLabel || "1:00";
  const contactText =
    lastServerContactAt == null
      ? t("tray.contact_never")
      : formatContactAge(Date.now() - lastServerContactAt);
  // Windows tray tooltips support a second line via \n.
  tray.setToolTip(`TickNote — ${label}\n${contactText}`);

  const stale = isTrayContactStale();
  if (trayIconIsStale !== stale) {
    trayIconIsStale = stale;
    const img = stale ? trayIconStale : trayIconOk;
    if (img && !img.isEmpty()) {
      tray.setImage(img);
    }
  }
}

function startTrayContactTimer() {
  if (trayContactTimer) clearInterval(trayContactTimer);
  trayContactTimer = setInterval(() => {
    updateTrayPresentation();
  }, 1000);
}

function createTray() {
  loadTrayIcons();
  const icon = trayIconOk || nativeImage.createEmpty();

  tray = new Tray(icon);
  trayIconIsStale = false;
  lastTrayCountdownLabel = "1:00";
  updateTrayPresentation();
  refreshTrayMenu();
  startTrayContactTimer();

  tray.on("click", () => {
    if (!mainWindow) return;
    if (mainWindow.isVisible()) {
      try {
        mainWindow.webContents.executeJavaScript(
          `window.__ticknoteFlushForQuit
            ? window.__ticknoteFlushForQuit()
            : Promise.resolve()`,
          true
        );
      } catch {
        // ignore
      }
      mainWindow.hide();
    } else {
      mainWindow.show();
      mainWindow.focus();
      pinMainWindow();
    }
  });
}

ipcMain.on("countdown:tick", (_event, label) => {
  if (typeof label === "string") {
    lastTrayCountdownLabel = label;
  }
  updateTrayPresentation();
});

ipcMain.handle("countdown:get-tick-sound", () => tickSoundEnabled);

ipcMain.handle("countdown:set-tick-sound", (_event, enabled) => {
  tickSoundEnabled = Boolean(enabled);
  saveSettings();
  refreshTrayMenu();
  sendToRenderer("countdown:tick-sound", tickSoundEnabled);
  broadcastSettings();
  return tickSoundEnabled;
});

ipcMain.handle("countdown:get-alert-cue", () => alertCueEnabled);

ipcMain.handle("countdown:set-alert-cue", (_event, enabled) => {
  alertCueEnabled = Boolean(enabled);
  saveSettings();
  refreshTrayMenu();
  sendToRenderer("countdown:alert-cue", alertCueEnabled);
  broadcastSettings();
  return alertCueEnabled;
});

ipcMain.on("countdown:resize-height", (_event, contentHeight) => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const height = Math.max(
    WINDOW_HEIGHT_BASE,
    Math.min(280, Math.round(Number(contentHeight) || WINDOW_HEIGHT_BASE))
  );
  const bounds = mainWindow.getBounds();
  if (bounds.height === height) return;
  // setBounds drops Z-order on Windows; re-pin after resize.
  mainWindow.setBounds({ ...bounds, height }, false);
  pinMainWindow();
});

ipcMain.handle("stats:get-prefs", () => getStatsPrefsPayload());

ipcMain.handle("stats:set-prefs", (_event, patch) => {
  if (!patch || typeof patch !== "object") return getStatsPrefsPayload();

  const wasMini = statsPrefs.mini;

  if (typeof patch.alwaysOnTop === "boolean") {
    statsPrefs.alwaysOnTop = patch.alwaysOnTop;
  }
  if (typeof patch.locked === "boolean") {
    statsPrefs.locked = patch.locked;
  }
  if (typeof patch.opacity === "number") {
    statsPrefs.opacity = Math.min(1, Math.max(0.45, patch.opacity));
  }
  if (typeof patch.mini === "boolean") {
    statsPrefs.mini = patch.mini;
  }
  if (typeof patch.showDevice === "boolean") {
    statsPrefs.showDevice = patch.showDevice;
  }

  if (wasMini !== statsPrefs.mini) {
    applyMiniLayout(statsPrefs.mini);
  }

  saveSettings();
  applyStatsWindowPrefs();
  return getStatsPrefsPayload();
});

ipcMain.handle("sessions:list", () => visibleSessions(loadSessions()));

ipcMain.handle("sessions:dismissed-gaps", () => dismissedGaps);

ipcMain.handle("sessions:dismiss-gap", (_event, gapId) => {
  const id = String(gapId || "").trim();
  if (!id) return dismissedGaps;
  if (!dismissedGaps.includes(id)) {
    dismissedGaps.unshift(id);
    dismissedGaps = dismissedGaps.slice(0, 2000);
    saveSettings();
  }
  return dismissedGaps;
});

ipcMain.handle("sessions:add", (_event, session) => {
  if (!session || typeof session !== "object") {
    return loadSessions();
  }

  // Tiny blank stubs are not history — keep/resume as draft instead.
  if (!shouldCommitSession(session)) {
    if (session.startedAt) {
      const extracted = extractTagsFromNote(
        String(session.note || "").trim(),
        session.tags
      );
      saveDraft({
        note: extracted.note || t("common.unnamed"),
        details: normalizeDetails(session.details),
        attachments: normalizeAttachments(session.attachments),
        tags: normalizeTagList(extracted.tags),
        rounds: Math.max(0, Number(session.rounds) || 0),
        minutes: Math.max(0, Number(session.minutes) || 0),
        startedAt: session.startedAt,
        endedAt: session.endedAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }
    return visibleSessions(loadSessions());
  }

  const sessions = loadSessions();
  const expanded = expandSessionByNotePipe(session);
  for (const item of expanded) absorbTagsIntoCatalog(item.tags);
  sessions.unshift(...expanded);
  const merged = mergeAdjacentIdenticalSessions(sessions);
  saveSessions(merged.sessions);
  clearDraft();
  broadcastSessions(merged.sessions, { force: true });
  // Push first so a concurrent pull cannot hide the brand-new row.
  syncNow({ quiet: true, preferPushFirst: true }).catch(() => {});
  return visibleSessions(merged.sessions);
});

ipcMain.handle("sessions:update", (_event, payload) => {
  if (!payload || !payload.id) return visibleSessions(loadSessions());

  const sessions = loadSessions();
  const index = sessions.findIndex(
    (s) => s.id === payload.id && !isDeletedSession(s)
  );
  if (index < 0) return visibleSessions(sessions);

  const current = sessions[index];
  const now = new Date().toISOString();
  const next = normalizeSession(
    {
      ...current,
      note: payload.note !== undefined ? payload.note : current.note,
      details:
        payload.details !== undefined ? payload.details : current.details,
      attachments:
        payload.attachments !== undefined
          ? payload.attachments
          : current.attachments,
      tags: payload.tags !== undefined ? payload.tags : current.tags,
      rounds: payload.rounds !== undefined ? payload.rounds : current.rounds,
      minutes: payload.minutes !== undefined ? payload.minutes : current.minutes,
      device: current.device || getDeviceLabel(),
      startedAt:
        payload.startedAt !== undefined ? payload.startedAt : current.startedAt,
      endedAt: payload.endedAt !== undefined ? payload.endedAt : current.endedAt,
      updatedAt: now,
      deleted: false,
      isPrivate:
        payload.isPrivate !== undefined
          ? Boolean(payload.isPrivate)
          : Boolean(current.isPrivate),
    },
    current.id
  );
  absorbTagsIntoCatalog(next.tags);

  let didSplit = false;
  if (payload.note !== undefined && parseNotePipeSegments(next.note)) {
    const expanded = expandSessionByNotePipe(next, current.id);
    didSplit = expanded.length > 1;
    for (const item of expanded) absorbTagsIntoCatalog(item.tags);
    sessions.splice(index, 1, ...expanded);
  } else {
    sessions[index] = next;
  }

  const merged = mergeAdjacentIdenticalSessions(sessions);
  saveSessions(merged.sessions);
  // Note edits often trigger a same-title merge — always refresh listeners.
  if (
    didSplit ||
    merged.changed ||
    payload.note !== undefined ||
    payload.isPrivate !== undefined ||
    payload.details !== undefined
  ) {
    broadcastSessions(merged.sessions, { force: true });
  } else {
    lastBroadcastFingerprint = sessionsFingerprint(
      visibleSessions(merged.sessions)
    );
  }
  // Push first so remote gets the edit (and merge tombstones) before pull.
  syncNow({ quiet: true, preferPushFirst: true }).catch(() => {});
  return visibleSessions(merged.sessions);
});

ipcMain.handle("sessions:save-draft", (_event, draft) => {
  if (!draft || typeof draft !== "object") return false;
  // Quit/resume needs even sub-threshold drafts; only require a start time.
  if (!draft.startedAt) {
    clearDraft();
    return false;
  }
  const extracted = extractTagsFromNote(
    String(draft.note || "").trim(),
    draft.tags
  );
  saveDraft({
    note: extracted.note || t("common.unnamed"),
    details: normalizeDetails(draft.details),
    attachments: normalizeAttachments(draft.attachments),
    tags: normalizeTagList(extracted.tags),
    rounds: Math.max(0, Number(draft.rounds) || 0),
    minutes: Math.max(0, Number(draft.minutes) || 0),
    startedAt: draft.startedAt || null,
    endedAt: draft.endedAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  return true;
});

ipcMain.handle("sessions:get-draft", () => loadDraft());

ipcMain.handle("tags:catalog-get", () => {
  const catalog = loadTagsCatalog();
  return { catalog, paths: catalogPaths(catalog) };
});

ipcMain.handle("tags:catalog-set", (_event, payload) => {
  const next = normalizeCatalog(payload?.catalog ?? payload);
  return applyCatalogAndRewriteSessions(next);
});

ipcMain.handle("tags:suggest", (_event, query) => {
  const { suggestTags } = require("./tag-utils");
  return suggestTags(loadTagsCatalog(), query, 10);
});

ipcMain.handle("sessions:clear-draft", () => {
  clearDraft();
  return true;
});

ipcMain.handle("attachments:pick", async () => {
  const parent =
    statsWindow && !statsWindow.isDestroyed() ? statsWindow : mainWindow;
  const result = await dialog.showOpenDialog(parent || undefined, {
    properties: ["openFile", "multiSelections"],
    filters: [
      { name: "All Files", extensions: ["*"] },
      {
        name: "Images",
        extensions: ["png", "jpg", "jpeg", "gif", "webp", "bmp"],
      },
    ],
  });
  if (result.canceled || !result.filePaths?.length) return [];

  const metas = [];
  for (const filePath of result.filePaths) {
    try {
      const buffer = fs.readFileSync(filePath);
      const name = path.basename(filePath);
      const meta = storeAttachmentBuffer(buffer, {
        name,
        mime: guessMimeFromName(name),
      });
      const uploaded = await uploadAttachmentIfLoggedIn(meta);
      metas.push(uploaded);
    } catch (err) {
      dialog.showErrorBox(
        t("dialog.attach_fail_title"),
        err.message || String(err)
      );
    }
  }
  return metas;
});

ipcMain.handle("attachments:from-buffer", async (_event, payload) => {
  if (!payload || typeof payload !== "object") return null;
  const base64 = String(payload.base64 || "").replace(/^data:[^;]+;base64,/, "");
  if (!base64) return null;
  try {
    const buffer = Buffer.from(base64, "base64");
    const mime = payload.mime || guessMimeFromName(payload.name);
    const name =
      String(payload.name || "").trim() ||
      timestampAttachmentName(mime, "paste.bin");
    const meta = storeAttachmentBuffer(buffer, { name, mime });
    return uploadAttachmentIfLoggedIn(meta);
  } catch (err) {
    dialog.showErrorBox(
      t("dialog.attach_fail_title"),
      err.message || String(err)
    );
    return null;
  }
});

ipcMain.handle("attachments:read-preview", (_event, sha256) => {
  const hash = String(sha256 || "")
    .trim()
    .toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(hash)) return null;
  const filePath = attachmentLocalPath(hash);
  if (!fs.existsSync(filePath)) return null;
  const buffer = fs.readFileSync(filePath);
  if (buffer.length > ATTACHMENT_MAX_BYTES) return null;
  return `data:application/octet-stream;base64,${buffer.toString("base64")}`;
});

ipcMain.handle("attachments:open", async (_event, sha256, name) => {
  const hash = String(sha256 || "")
    .trim()
    .toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(hash)) return false;
  let filePath = attachmentLocalPath(hash);
  if (!fs.existsSync(filePath) && accountToken) {
    try {
      const buffer = await accountApi.downloadAttachment(hash, name);
      fs.writeFileSync(filePath, buffer);
    } catch {
      return false;
    }
  }
  if (!fs.existsSync(filePath)) return false;
  const openTarget = filePath;
  if (name) {
    const safe = String(name).replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_");
    const linked = path.join(ATTACHMENTS_DIR(), `${hash.slice(0, 8)}-${safe}`);
    try {
      if (!fs.existsSync(linked)) fs.copyFileSync(filePath, linked);
      await shell.openPath(linked);
      return true;
    } catch {
      // fall through
    }
  }
  await shell.openPath(openTarget);
  return true;
});

ipcMain.handle("attachments:local-path", (_event, sha256) => {
  const hash = String(sha256 || "")
    .trim()
    .toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(hash)) return null;
  const filePath = attachmentLocalPath(hash);
  return fs.existsSync(filePath) ? filePath : null;
});

ipcMain.on("stats:open", () => {
  openStatsWindow();
});

ipcMain.on("stats:close", () => {
  if (statsWindow && !statsWindow.isDestroyed()) {
    statsWindow.close();
  }
});

ipcMain.handle("settings:get", () => getSettingsPayload());

ipcMain.handle("settings:save", async (_event, patch) => {
  if (!patch || typeof patch !== "object") return getSettingsPayload();

  if (typeof patch.syncApiBase === "string") {
    const next = patch.syncApiBase.trim().replace(/\/$/, "");
    if (next) {
      try {
        const url = new URL(next);
        if (!/^https?:$/.test(url.protocol)) {
          throw new Error(t("dialog.bad_sync_url"));
        }
        syncApiBase = url.origin + (url.pathname === "/" ? "" : url.pathname);
      } catch (err) {
        throw new Error(err.message || t("dialog.bad_sync_url_generic"));
      }
    } else {
      syncApiBase = DEFAULT_API_BASE;
    }
  }

  if (typeof patch.machineName === "string") {
    const trimmed = patch.machineName.trim();
    if (trimmed) {
      const oldName = machineName || defaultMachineName();
      const oldLabel = getDeviceLabel();
      machineName = trimmed;
      const newLabel = getDeviceLabel();
      rewriteSessionDevices(oldName, oldLabel, newLabel);
      rewriteSessionDevices(
        defaultMachineName(),
        `${defaultMachineName()} · ${APP_DISPLAY_NAME}`,
        newLabel
      );
    }
  }

  if (typeof patch.locale === "string") {
    const nextLocale = normalizeLocale(patch.locale);
    if (nextLocale !== appLocale) {
      appLocale = nextLocale;
      setLocale(appLocale);
      broadcastLocale();
    }
  }

  if (typeof patch.tickSoundEnabled === "boolean") {
    tickSoundEnabled = patch.tickSoundEnabled;
    sendToRenderer("countdown:tick-sound", tickSoundEnabled);
  }
  if (typeof patch.alertCueEnabled === "boolean") {
    alertCueEnabled = patch.alertCueEnabled;
    sendToRenderer("countdown:alert-cue", alertCueEnabled);
  }

  saveSettings();
  refreshTrayMenu();
  broadcastSettings();
  syncNow({ quiet: true }).catch(() => {});
  return getSettingsPayload();
});

ipcMain.handle("settings:login", async () => {
  await accountLoginOrRegister("login");
  return getSettingsPayload();
});

ipcMain.handle("settings:register", async () => {
  await accountLoginOrRegister("register");
  return getSettingsPayload();
});

ipcMain.handle("settings:logout", () => {
  logoutAccount();
  return getSettingsPayload();
});

ipcMain.handle("settings:sync", async () => {
  await syncNow({ quiet: true });
  return getSettingsPayload();
});

ipcMain.handle("settings:change-data-dir", async () => {
  await changeDataDirectory();
  broadcastSettings();
  return getSettingsPayload();
});

ipcMain.handle("settings:open-data-dir", async () => {
  await shell.openPath(getDataDir());
  return true;
});

ipcMain.handle("settings:mcp-save", async (_event, patch) => {
  if (!patch || typeof patch !== "object") return getSettingsPayload();
  if (typeof patch.enabled === "boolean") mcpEnabled = patch.enabled;
  if (typeof patch.port === "number" && patch.port > 1023 && patch.port < 65536) {
    mcpPort = Math.floor(patch.port);
  }
  saveSettings();
  try {
    await syncLocalMcpServer();
  } catch (err) {
    throw new Error(t("dialog.mcp_start_fail", { err: err.message || err }));
  }
  broadcastSettings();
  return getSettingsPayload();
});

ipcMain.handle("settings:mcp-rotate-token", async () => {
  mcpToken = newLocalMcpToken();
  saveSettings();
  if (mcpEnabled) {
    try {
      await syncLocalMcpServer();
    } catch {
      // keep token even if restart fails
    }
  }
  broadcastSettings();
  return { ...getSettingsPayload(), mcpToken };
});

ipcMain.handle("settings:mcp-revoke-token", async () => {
  mcpToken = "";
  saveSettings();
  if (mcpEnabled) {
    try {
      await syncLocalMcpServer();
    } catch {
      // ignore
    }
  }
  broadcastSettings();
  return getSettingsPayload();
});

ipcMain.on("settings:close", () => {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.close();
  }
});

ipcMain.handle("app:get-locale", () => appLocale || "en");

ipcMain.handle("about:get-info", () => ({
  version: app.getVersion(),
  locale: appLocale || "en",
}));

ipcMain.on("about:open-github", () => {
  shell.openExternal(ABOUT_GITHUB);
});

ipcMain.on("about:open-website", () => {
  shell.openExternal(ABOUT_WEBSITE);
});

ipcMain.on("about:open-timeline", () => {
  shell.openExternal(syncApiBase || TIMELINE_URL);
});

ipcMain.on("about:close", () => {
  if (aboutWindow && !aboutWindow.isDestroyed()) {
    aboutWindow.close();
  }
});

app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

if (process.platform === "win32") {
  app.disableHardwareAcceleration();
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    // First launch used to await cloud sync before createWindow — a second
    // click then hit the single-instance lock with no window → "没反应".
    if (!mainWindow || mainWindow.isDestroyed()) {
      createWindow();
      return;
    }
    mainWindow.show();
    mainWindow.focus();
    pinMainWindow();
  });

  app.whenReady().then(async () => {
    await ensureDataDirectoryConfigured();
    loadSettings();
    // Local prep only — keep this off the network path so the HUD appears fast.
    try {
      repairSessionDurations();
      prepareDraftForLaunch();
      rebaseDraftAgainstSessions();
    } catch (err) {
      console.error("startup local prep failed", err);
    }

    if (process.platform === "darwin" && app.dock) {
      app.dock.hide();
    }

    Menu.setApplicationMenu(null);
    // Show UI first. Sync runs in the background (incremental when lastSyncAt exists).
    createWindow();
    createTray();
    startSyncTimer();
    syncLocalMcpServer().catch((err) => {
      mcpLastError = err?.message || String(err);
    });

    if (accountToken) {
      // Incremental by default; heal with a full pull when due / never done.
      syncNow({ quiet: true, fullPull: shouldFullPull() })
        .then(() => {
          const rebased = rebaseDraftAgainstSessions();
          if (rebased) sendToRenderer("countdown:rebase-draft", rebased);
        })
        .catch(() => {
          // Offline / auth errors — local draft rules already applied.
        });
    }

    // Sleep / display changes often drop HWND_TOPMOST on Windows.
    const reassertPins = () => {
      pinMainWindow();
      pinStatsWindow();
    };
    screen.on("display-metrics-changed", reassertPins);
    powerMonitor.on("resume", reassertPins);
    powerMonitor.on("unlock-screen", reassertPins);

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      } else {
        mainWindow?.show();
        pinMainWindow();
      }
    });
  });
}

app.on("window-all-closed", () => {
  // Keep running in tray on all platforms; only tray Quit exits.
});

let quitFinalizeDone = false;

async function finalizeBeforeQuit() {
  if (mainWindow) {
    mainWindow.setClosable(true);
  }

  // Persist the open round as a draft so the next launch can continue it
  // (covering the offline gap). Do not promote into history on quit —
  // that used to create a short「未命名」plus an idle gap on restart.
  try {
    if (mainWindow && !mainWindow.isDestroyed()) {
      await mainWindow.webContents.executeJavaScript(
        `window.__ticknoteFlushForQuit
          ? window.__ticknoteFlushForQuit()
          : Promise.resolve()`,
        true
      );
    }
  } catch {
    // Best-effort; last autosaved draft.json is still usable.
  }

  // Touch updatedAt so relaunch stale-checks keep a just-saved draft alive
  // even if the renderer flush raced shutdown.
  try {
    const draft = loadDraft();
    if (draft?.startedAt) {
      saveDraft({
        ...draft,
        endedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }
  } catch {
    // ignore
  }

  if (localMcp) {
    try {
      await localMcp.stop();
    } catch {
      // ignore
    }
  }
}

app.on("before-quit", (event) => {
  if (quitFinalizeDone) return;
  event.preventDefault();
  quitFinalizeDone = true;
  finalizeBeforeQuit().finally(() => {
    app.quit();
  });
});
