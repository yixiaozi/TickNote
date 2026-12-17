const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { db, DATA_DIR } = require("./db");
const { createMcpHandler, newMcpToken } = require("./mcp");
const {
  normalizeTagList,
  normalizeCatalog,
  catalogPaths,
  catalogPathRewrites,
  rewriteTagList,
  ensureCatalogPaths,
  extractTagsFromNote,
} = require("../public/tag-utils");

const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;
const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
const AVATAR_MIME_OK = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const DETAILS_MAX_CHARS = 50_000;
const ATTACHMENTS_ROOT = path.join(DATA_DIR, "attachments");
fs.mkdirSync(ATTACHMENTS_ROOT, { recursive: true });

const PORT = Number(process.env.PORT || 3015);
const HOST = process.env.HOST || "127.0.0.1";
const JWT_SECRET =
  process.env.JWT_SECRET ||
  crypto
    .createHash("sha256")
    .update(`ticknote-timeline-${HOST}-${PORT}`)
    .digest("hex");
const TOKEN_DAYS = Number(process.env.TOKEN_DAYS || 90);
const PUBLIC_DIR = path.join(__dirname, "..", "public");

const API_ERRORS = {
  en: {
    not_logged_in: "Not logged in",
    session_expired: "Session expired",
    username_invalid:
      "Username must be 2–32 characters (letters, numbers, Chinese, . _ -)",
    password_invalid: "Password must be 6–72 characters",
    username_taken: "Username is already taken",
    bad_credentials: "Incorrect username or password",
    public_not_found: "Public page not found or not enabled",
    attachment_too_large: "Attachment must be 10MB or smaller",
    attachment_missing: "Attachment not found",
    attachment_invalid: "Invalid attachment",
    avatar_invalid: "Avatar must be a JPEG, PNG, WebP, or GIF under 2MB",
    server_error: "Server error",
    invalid_time: "Invalid time value",
    invalid_range: "End time must be after start time",
    admin_only: "Admin only",
    admin_protected: "The admin account cannot be deleted or renamed",
    user_not_found: "User not found",
  },
  zh: {
    not_logged_in: "未登录",
    session_expired: "登录已失效",
    username_invalid: "用户名需 2-32 位（字母/数字/中文/._-）",
    password_invalid: "密码需 6-72 位",
    username_taken: "用户名已被占用",
    bad_credentials: "用户名或密码错误",
    public_not_found: "公开主页不存在或未开启",
    attachment_too_large: "附件不能超过 10MB",
    attachment_missing: "附件不存在",
    attachment_invalid: "附件无效",
    avatar_invalid: "头像需为 JPEG/PNG/WebP/GIF，且不超过 2MB",
    server_error: "服务器错误",
    invalid_time: "时间格式无效",
    invalid_range: "结束时间必须晚于开始时间",
    admin_only: "仅管理员可操作",
    admin_protected: "管理员账号不可删除或改名",
    user_not_found: "用户不存在",
  },
};

/** 唯一管理员用户名（大小写不敏感） */
const ADMIN_USERNAME = "admin";

function isAdminUser(user) {
  return (
    Boolean(user) &&
    String(user.username || "").trim().toLowerCase() === ADMIN_USERNAME
  );
}

const app = express();
app.set("trust proxy", 1);
app.use(cors());
app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(
  express.static(PUBLIC_DIR, {
    setHeaders(res, filePath) {
      if (!String(filePath).endsWith(".shortcut")) return;
      // Signed AEA1 files: iOS Shortcuts opens these from Safari/Chrome downloads.
      res.setHeader("Content-Type", "application/octet-stream");
      res.setHeader("Access-Control-Allow-Origin", "*");
      const download = String(res.req?.query?.download || "");
      const disposition =
        download === "1"
          ? 'attachment; filename="TickNote-Add-Session.shortcut"'
          : 'inline; filename="TickNote-Add-Session.shortcut"';
      res.setHeader("Content-Disposition", disposition);
    },
  })
);

function requestLocale(req) {
  const header =
    req.headers["x-ticknote-locale"] ||
    req.headers["accept-language"] ||
    "en";
  const raw = String(header).toLowerCase();
  return raw.startsWith("zh") ? "zh" : "en";
}

function apiError(req, key) {
  const locale = requestLocale(req);
  const dict = API_ERRORS[locale] || API_ERRORS.en;
  return {
    error: dict[key] || API_ERRORS.en[key] || key,
    errorKey: key,
  };
}

function nowIso() {
  return new Date().toISOString();
}

function signToken(user) {
  return jwt.sign(
    { sub: user.id, username: user.username },
    JWT_SECRET,
    { expiresIn: `${TOKEN_DAYS}d` }
  );
}

function parseSensitiveWords(raw) {
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === "string") {
    const text = raw.trim();
    if (!text) list = [];
    else {
      try {
        const parsed = JSON.parse(text);
        list = Array.isArray(parsed)
          ? parsed
          : text.split(/[\n,，]/g);
      } catch {
        list = text.split(/[\n,，]/g);
      }
    }
  }
  const out = [];
  const seen = new Set();
  for (const item of list) {
    const w = String(item || "").trim().slice(0, 40);
    if (!w || seen.has(w.toLowerCase())) continue;
    seen.add(w.toLowerCase());
    out.push(w);
    if (out.length >= 100) break;
  }
  return out;
}

function sensitiveWordsFromUser(row) {
  return parseSensitiveWords(row?.sensitive_words);
}

function tagsCatalogFromUser(row) {
  try {
    return normalizeCatalog(JSON.parse(row?.tags_catalog_json || "[]"));
  } catch {
    return [];
  }
}

function userOwnerFields(row) {
  return {
    ...userPublicFields(row),
    sensitiveWords: sensitiveWordsFromUser(row),
    tagsCatalog: tagsCatalogFromUser(row),
  };
}

function sanitizeAvatarLink(raw) {
  const s = String(raw || "").trim().slice(0, 500);
  if (!s) return "";
  if (s.startsWith("/") && !s.startsWith("//")) return s;
  try {
    const u = new URL(s);
    if (u.protocol === "http:" || u.protocol === "https:") return u.toString();
  } catch {
    /* ignore */
  }
  return "";
}

function userPublicFields(row) {
  const hasAvatar = Boolean(row.avatar_sha);
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name || row.username,
    bio: row.bio || "",
    isPublic: Boolean(row.is_public),
    publicTitle: row.public_title || "",
    showPublicDevices:
      row.show_public_devices == null ? true : Boolean(row.show_public_devices),
    createdAt: row.created_at,
    publicUrl: `/${encodeURIComponent(row.username)}/public`,
    hasMcpToken: Boolean(row.mcp_token),
    mcpUrl: "/mcp",
    isAdmin: isAdminUser(row),
    hasAvatar,
    avatarUrl: hasAvatar
      ? `/api/avatars/${encodeURIComponent(row.username)}`
      : null,
    avatarLink: sanitizeAvatarLink(row.avatar_link),
  };
}

const USER_SELECT_PUBLIC =
  `id, username, display_name, bio, is_public, public_title, created_at, mcp_token, sensitive_words, show_public_devices, tags_catalog_json, avatar_sha, avatar_mime, avatar_link`;
const USER_SELECT_AUTH = `${USER_SELECT_PUBLIC}, password_hash`;

function getUserById(id) {
  return db
    .prepare(`SELECT ${USER_SELECT_PUBLIC} FROM users WHERE id = ?`)
    .get(id);
}

function getUserByUsername(username) {
  return db
    .prepare(
      `SELECT ${USER_SELECT_AUTH} FROM users WHERE username = ? COLLATE NOCASE`
    )
    .get(username);
}

function getUserByMcpToken(token) {
  if (!token) return null;
  return db
    .prepare(`SELECT ${USER_SELECT_PUBLIC} FROM users WHERE mcp_token = ?`)
    .get(token);
}

function getUserFromAuthJwt(token) {
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    return getUserById(payload.sub);
  } catch {
    return null;
  }
}

function authRequired(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json(apiError(req, "not_logged_in"));
  const user = getUserFromAuthJwt(token) || getUserByMcpToken(token);
  if (!user) return res.status(401).json(apiError(req, "session_expired"));
  req.user = user;
  next();
}

function adminRequired(req, res, next) {
  authRequired(req, res, () => {
    if (!isAdminUser(req.user)) {
      return res.status(403).json(apiError(req, "admin_only"));
    }
    next();
  });
}

function adminUserSummary(row) {
  const stats = db
    .prepare(
      `SELECT
         COUNT(*) AS sessionCount,
         COALESCE(SUM(CASE WHEN deleted = 0 THEN minutes ELSE 0 END), 0) AS totalMinutes,
         MAX(updated_at) AS lastUpdated
       FROM sessions WHERE user_id = ?`
    )
    .get(row.id);
  return {
    ...userPublicFields(row),
    sessionCount: Number(stats?.sessionCount) || 0,
    totalMinutes: Math.round((Number(stats?.totalMinutes) || 0) * 10) / 10,
    lastUpdated: stats?.lastUpdated || null,
    hasPassword: Boolean(row.password_hash),
    passwordAlgo: "bcrypt",
  };
}

function applyUserSettings(userId, body = {}) {
  const current = getUserById(userId);
  const displayName = String(body.displayName ?? current.display_name ?? "")
    .trim()
    .slice(0, 40);
  const bio = String(body.bio ?? current.bio ?? "").trim().slice(0, 280);
  const publicTitle = String(body.publicTitle ?? current.public_title ?? "")
    .trim()
    .slice(0, 80);
  const avatarLink =
    body.avatarLink !== undefined
      ? sanitizeAvatarLink(body.avatarLink)
      : sanitizeAvatarLink(current.avatar_link);
  const isPublic =
    typeof body.isPublic === "boolean"
      ? body.isPublic
        ? 1
        : 0
      : current.is_public
        ? 1
        : 0;
  const sensitiveWords =
    body.sensitiveWords !== undefined
      ? parseSensitiveWords(body.sensitiveWords)
      : sensitiveWordsFromUser(current);
  const showPublicDevices =
    typeof body.showPublicDevices === "boolean"
      ? body.showPublicDevices
        ? 1
        : 0
      : current.show_public_devices == null
        ? 1
        : current.show_public_devices
          ? 1
          : 0;
  db.prepare(
    `UPDATE users
     SET display_name = ?, bio = ?, public_title = ?, is_public = ?, sensitive_words = ?, show_public_devices = ?, avatar_link = ?
     WHERE id = ?`
  ).run(
    displayName || current.username,
    bio,
    publicTitle,
    isPublic,
    JSON.stringify(sensitiveWords),
    showPublicDevices,
    avatarLink,
    userId
  );
  return getUserById(userId);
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
      createdAt: String(raw.createdAt || nowIso()),
    });
  }
  return out.slice(0, 40);
}

function normalizeSession(raw, fallbackUpdatedAt) {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.id || "").trim();
  if (!id) return null;
  const updatedAt = String(
    raw.updatedAt || raw.endedAt || raw.startedAt || fallbackUpdatedAt || nowIso()
  );
  const attachments = normalizeAttachments(
    raw.attachments != null
      ? raw.attachments
      : (() => {
          try {
            return JSON.parse(raw.attachments_json || "[]");
          } catch {
            return [];
          }
        })()
  );
  const isPrivate = Boolean(
    raw.isPrivate ?? raw.is_private ?? raw.private ?? false
  );
  let tagsRaw = raw.tags;
  if (tagsRaw == null && raw.tags_json != null) {
    try {
      tagsRaw = JSON.parse(raw.tags_json || "[]");
    } catch {
      tagsRaw = [];
    }
  }
  // Strip leftover #tags from note if client forgot; merge into tags.
  const extracted = extractTagsFromNote(
    String(raw.note || "").trim(),
    tagsRaw
  );
  return {
    id,
    note: extracted.note || "未命名",
    details: String(raw.details || "").slice(0, DETAILS_MAX_CHARS),
    attachments_json: JSON.stringify(attachments),
    tags_json: JSON.stringify(normalizeTagList(extracted.tags)),
    rounds: Math.max(0, Number(raw.rounds) || 0),
    minutes: Math.max(0, Number(raw.minutes) || 0),
    device: String(raw.device || "").trim(),
    started_at: raw.startedAt || raw.started_at || null,
    ended_at: raw.endedAt || raw.ended_at || null,
    updated_at: updatedAt,
    deleted: raw.deleted ? 1 : 0,
    is_private: isPrivate ? 1 : 0,
  };
}

function rowToSession(row) {
  let attachments = [];
  try {
    attachments = normalizeAttachments(JSON.parse(row.attachments_json || "[]"));
  } catch {
    attachments = [];
  }
  let tags = [];
  try {
    tags = normalizeTagList(JSON.parse(row.tags_json || "[]"));
  } catch {
    tags = [];
  }
  return {
    id: row.id,
    note: row.note,
    details: row.details || "",
    attachments,
    tags,
    rounds: row.rounds,
    minutes: row.minutes,
    device: row.device,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    updatedAt: row.updated_at,
    deleted: Boolean(row.deleted),
    isPrivate: Boolean(row.is_private),
  };
}

function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function maskSensitiveText(text, words) {
  let out = String(text ?? "");
  if (!out || !Array.isArray(words) || !words.length) return out;
  const sorted = [...words]
    .map((w) => String(w || "").trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  for (const word of sorted) {
    const re = new RegExp(escapeRegExp(word), "gi");
    out = out.replace(re, (match) => "*".repeat(Math.max(1, match.length)));
  }
  return out;
}

function maskSessionForPublic(session, words, { showDevices = true } = {}) {
  if (!session || session.deleted || session.isPrivate) return null;
  const attachments = Array.isArray(session.attachments)
    ? session.attachments.map((att) => ({
        ...att,
        name: maskSensitiveText(att.name || "file", words),
      }))
    : [];
  const tags = normalizeTagList(session.tags).map((tag) =>
    maskSensitiveText(tag, words)
  );
  return {
    ...session,
    note: maskSensitiveText(session.note, words),
    details: maskSensitiveText(session.details, words),
    attachments,
    tags,
    device: showDevices ? session.device || "" : "",
    isPrivate: false,
  };
}

function listPublicSessionsForUser(userId) {
  return listSessionsForUser(userId).filter((row) => !row.is_private);
}

function toPublicSessionPayload(user, rows, { day = null } = {}) {
  const words = sensitiveWordsFromUser(user);
  const showDevices =
    user?.show_public_devices == null ? true : Boolean(user.show_public_devices);
  let filtered = rows;
  if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) {
    filtered = rows.filter((row) => sessionBelongsToDay(row, day));
  }
  return filtered
    .map((row) =>
      maskSessionForPublic(rowToSession(row), words, { showDevices })
    )
    .filter(Boolean);
}

function userAttachmentDir(userId) {
  const dir = path.join(ATTACHMENTS_ROOT, String(userId));
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function userAttachmentPath(userId, sha256) {
  return path.join(userAttachmentDir(userId), String(sha256).toLowerCase());
}

function saveAttachmentBuffer(userId, buffer, { name, mime }) {
  if (!Buffer.isBuffer(buffer) || buffer.length <= 0) {
    const err = new Error("attachment_invalid");
    err.code = "attachment_invalid";
    throw err;
  }
  if (buffer.length > ATTACHMENT_MAX_BYTES) {
    const err = new Error("attachment_too_large");
    err.code = "attachment_too_large";
    throw err;
  }
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
  const dest = userAttachmentPath(userId, sha256);
  if (!fs.existsSync(dest)) {
    fs.writeFileSync(dest, buffer);
  }
  return {
    id: sha256.slice(0, 12),
    name: String(name || "file").slice(0, 255),
    mime: String(mime || "application/octet-stream").slice(0, 120),
    size: buffer.length,
    sha256,
    createdAt: nowIso(),
  };
}

function userSessionReferencesAttachment(userId, sha256, { publicOnly = false } = {}) {
  const hash = String(sha256 || "")
    .trim()
    .toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(hash)) return false;
  const rows = db
    .prepare(
      publicOnly
        ? `SELECT attachments_json FROM sessions
           WHERE user_id = ? AND deleted = 0 AND is_private = 0`
        : `SELECT attachments_json FROM sessions
           WHERE user_id = ? AND deleted = 0`
    )
    .all(userId);
  for (const row of rows) {
    try {
      const list = JSON.parse(row.attachments_json || "[]");
      if (
        Array.isArray(list) &&
        list.some((a) => String(a?.sha256 || "").toLowerCase() === hash)
      ) {
        return true;
      }
    } catch {
      // ignore
    }
  }
  return false;
}

/** Read raw request body with size limit (for octet-stream uploads). */
function readRequestBuffer(req, limit = ATTACHMENT_MAX_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error("attachment_too_large"), { code: "attachment_too_large" }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

/** Minimal multipart/form-data parser for a single "file" field. */
function parseMultipartFile(req, limit = ATTACHMENT_MAX_BYTES) {
  return new Promise((resolve, reject) => {
    const contentType = String(req.headers["content-type"] || "");
    const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
    if (!boundaryMatch) {
      reject(Object.assign(new Error("attachment_invalid"), { code: "attachment_invalid" }));
      return;
    }
    const boundary = boundaryMatch[1] || boundaryMatch[2];
    readRequestBuffer(req, limit + 1024 * 256)
      .then((buf) => {
        const text = buf.toString("binary");
        const parts = text.split(`--${boundary}`);
        for (const part of parts) {
          if (!part || part === "--\r\n" || part === "--") continue;
          const sep = part.indexOf("\r\n\r\n");
          if (sep < 0) continue;
          const head = part.slice(0, sep);
          if (!/name="file"/i.test(head) && !/filename="/i.test(head)) continue;
          const nameMatch = head.match(/filename="([^"]*)"/i);
          const mimeMatch = head.match(/Content-Type:\s*([^\r\n]+)/i);
          let body = part.slice(sep + 4);
          if (body.endsWith("\r\n")) body = body.slice(0, -2);
          const buffer = Buffer.from(body, "binary");
          if (buffer.length > limit) {
            reject(
              Object.assign(new Error("attachment_too_large"), {
                code: "attachment_too_large",
              })
            );
            return;
          }
          resolve({
            buffer,
            name: nameMatch ? nameMatch[1] : "file",
            mime: mimeMatch ? mimeMatch[1].trim() : "application/octet-stream",
          });
          return;
        }
        reject(
          Object.assign(new Error("attachment_invalid"), { code: "attachment_invalid" })
        );
      })
      .catch(reject);
  });
}

/** Sessions longer than this are outliers (e.g. overnight gaps) and excluded from stats. */
const STATS_SESSION_MAX_MINUTES = 10 * 60;

function buildSummary(rows) {
  const byDay = new Map();
  const byDevice = new Map();
  const byHour = Array.from({ length: 24 }, () => 0);
  let totalMinutes = 0;
  let totalSessions = 0;

  for (const row of rows) {
    const minutes = Number(row.minutes) || 0;
    // Skip absurd durations so day totals / charts stay meaningful.
    if (minutes <= 0 || minutes > STATS_SESSION_MAX_MINUTES) continue;
    totalMinutes += minutes;
    totalSessions += 1;
    const when = row.ended_at || row.started_at || row.updated_at;
    const date = when ? new Date(when) : null;
    if (date && !Number.isNaN(date.getTime())) {
      const day = date.toISOString().slice(0, 10);
      byDay.set(day, (byDay.get(day) || 0) + minutes);
      byHour[date.getHours()] += minutes;
    }
    const device = row.device || "未知设备";
    byDevice.set(device, (byDevice.get(device) || 0) + minutes);
  }

  return {
    totalSessions,
    totalMinutes: Math.round(totalMinutes * 10) / 10,
    averageMinutes:
      totalSessions > 0
        ? Math.round((totalMinutes / totalSessions) * 10) / 10
        : 0,
    activeDays: byDay.size,
    days: [...byDay.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, minutes]) => ({
        date,
        minutes: Math.round(minutes * 10) / 10,
      })),
    devices: [...byDevice.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([device, minutes]) => ({
        device,
        minutes: Math.round(minutes * 10) / 10,
      })),
    hours: byHour.map((minutes, hour) => ({
      hour,
      minutes: Math.round(minutes * 10) / 10,
    })),
  };
}

function listSessionsForUser(userId) {
  return db
    .prepare(
      `SELECT * FROM sessions
       WHERE user_id = ? AND deleted = 0
       ORDER BY COALESCE(ended_at, started_at, updated_at) DESC`
    )
    .all(userId);
}

function parseOptionalIso(value) {
  if (value == null) return null;
  const s = String(value).trim();
  if (!s) return null;
  const ms = Date.parse(s);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
}

function parseOptionalBool(value) {
  if (typeof value === "boolean") return value;
  if (value == null || value === "") return null;
  const s = String(value).trim().toLowerCase();
  if (["1", "true", "yes", "y", "on"].includes(s)) return true;
  if (["0", "false", "no", "n", "off"].includes(s)) return false;
  return null;
}

function parseOptionalNumber(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function parseTagsInput(value) {
  if (value == null || value === "") return [];
  if (Array.isArray(value)) return normalizeTagList(value);
  const text = String(value).trim();
  if (!text) return [];
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) return normalizeTagList(parsed);
  } catch {
    /* fall through */
  }
  return normalizeTagList(
    text
      .split(/[,，\n]+/)
      .map((t) => t.replace(/^#/, "").trim())
      .filter(Boolean)
  );
}

/**
 * Latest usable session end at or before `beforeIso` (default: now).
 * Skips future ends and zero-length phantoms (start≈end / minutes≈0).
 */
function latestSessionEndIso(userId, beforeIso = null) {
  const beforeMs = Date.parse(beforeIso || nowIso());
  if (!Number.isFinite(beforeMs)) return null;
  const rows = db
    .prepare(
      `SELECT ended_at, started_at, minutes
       FROM sessions
       WHERE user_id = ? AND deleted = 0
       ORDER BY COALESCE(ended_at, started_at, updated_at) DESC
       LIMIT 40`
    )
    .all(userId);
  for (const row of rows) {
    const start = parseOptionalIso(row.started_at);
    let end = row.ended_at ? parseOptionalIso(row.ended_at) : null;
    const mins = Math.max(0, Number(row.minutes) || 0);
    if (!end && start) {
      end = new Date(Date.parse(start) + mins * 60000).toISOString();
    }
    if (!end) continue;
    const endMs = Date.parse(end);
    if (!Number.isFinite(endMs) || endMs > beforeMs) continue;
    // Ignore instantaneous markers left by older quick-session bugs.
    if (start) {
      const spanMs = endMs - Date.parse(start);
      if (!(spanMs > 1000) && mins < 0.05) continue;
    } else if (mins < 0.05) {
      continue;
    }
    return end;
  }
  return null;
}

/** username(lowercase) → Set of SSE response objects for public-page live updates */
const publicSseClients = new Map();

function publicSseKey(username) {
  return String(username || "")
    .trim()
    .toLowerCase();
}

function notifyPublicSessionsChanged(userId) {
  const user = getUserById(userId);
  if (!user || !user.is_public) return;
  const key = publicSseKey(user.username);
  const clients = publicSseClients.get(key);
  if (!clients || !clients.size) return;
  const payload = `event: sessions\ndata: ${JSON.stringify({
    updatedAt: nowIso(),
  })}\n\n`;
  for (const res of clients) {
    try {
      res.write(payload);
    } catch {
      /* drop on next close */
    }
  }
}

function upsertSessionRow(userId, session) {
  const result = db
    .prepare(
      `INSERT INTO sessions (
        id, user_id, note, details, attachments_json, tags_json, rounds, minutes, device,
        started_at, ended_at, updated_at, deleted, is_private
      ) VALUES (
        @id, @user_id, @note, @details, @attachments_json, @tags_json, @rounds, @minutes, @device,
        @started_at, @ended_at, @updated_at, @deleted, @is_private
      )
      ON CONFLICT(user_id, id) DO UPDATE SET
        note = excluded.note,
        details = excluded.details,
        attachments_json = excluded.attachments_json,
        tags_json = excluded.tags_json,
        rounds = excluded.rounds,
        minutes = excluded.minutes,
        device = excluded.device,
        started_at = excluded.started_at,
        ended_at = excluded.ended_at,
        updated_at = excluded.updated_at,
        deleted = excluded.deleted,
        is_private = excluded.is_private
      WHERE excluded.updated_at >= sessions.updated_at`
    )
    .run({ ...session, user_id: userId });
  try {
    const tags = JSON.parse(session.tags_json || "[]");
    if (Array.isArray(tags) && tags.length) {
      const current = tagsCatalogFromUser(getUserById(userId));
      const next = ensureCatalogPaths(current, tags);
      if (JSON.stringify(current) !== JSON.stringify(next)) {
        db.prepare(`UPDATE users SET tags_catalog_json = ? WHERE id = ?`).run(
          JSON.stringify(next),
          userId
        );
      }
    }
  } catch {
    /* ignore catalog errors */
  }
  const changed = result.changes > 0;
  if (changed) notifyPublicSessionsChanged(userId);
  return changed;
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "ticknote-timeline" });
});

function hourInShanghai(iso) {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return null;
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Shanghai",
      hour: "numeric",
      hourCycle: "h23",
    }).formatToParts(d);
    const hour = parts.find((p) => p.type === "hour");
    const n = Number(hour && hour.value);
    return Number.isFinite(n) ? n : d.getHours();
  } catch {
    return d.getHours();
  }
}

app.get("/api/meta", (_req, res) => {
  const users = db.prepare("SELECT COUNT(*) AS c FROM users").get().c;
  const sessions = db
    .prepare("SELECT COUNT(*) AS c FROM sessions WHERE deleted = 0")
    .get().c;
  const publicUsers = db
    .prepare("SELECT COUNT(*) AS c FROM users WHERE is_public = 1")
    .get().c;
  // 落地页「二十四扇门」：全站非私密记录按小时汇总（上海时区），高度反映真实活跃度
  const hourRows = db
    .prepare(
      `SELECT started_at, ended_at, updated_at, minutes
       FROM sessions
       WHERE deleted = 0 AND is_private = 0`
    )
    .all();
  const hours = Array.from({ length: 24 }, () => 0);
  for (const row of hourRows) {
    const minutes = Number(row.minutes) || 0;
    if (minutes <= 0 || minutes > STATS_SESSION_MAX_MINUTES) continue;
    const when = row.ended_at || row.started_at || row.updated_at;
    const hour = hourInShanghai(when);
    if (hour == null) continue;
    hours[hour] += minutes;
  }
  res.json({
    users,
    sessions,
    publicUsers,
    hours: hours.map((minutes, hour) => ({
      hour,
      minutes: Math.round(minutes * 10) / 10,
    })),
  });
});

app.post("/api/auth/register", (req, res) => {
  const username = String(req.body?.username || "").trim();
  const password = String(req.body?.password || "");
  if (!/^[a-zA-Z0-9_\u4e00-\u9fff.-]{2,32}$/.test(username)) {
    return res.status(400).json(apiError(req, "username_invalid"));
  }
  if (password.length < 6 || password.length > 72) {
    return res.status(400).json(apiError(req, "password_invalid"));
  }
  if (getUserByUsername(username)) {
    return res.status(409).json(apiError(req, "username_taken"));
  }
  const createdAt = nowIso();
  const info = db
    .prepare(
      `INSERT INTO users (username, password_hash, created_at, display_name)
       VALUES (?, ?, ?, ?)`
    )
    .run(username, bcrypt.hashSync(password, 10), createdAt, username);
  const user = getUserById(info.lastInsertRowid);
  res.status(201).json({
    token: signToken(user),
    user: userPublicFields(user),
  });
});

app.post("/api/auth/login", (req, res) => {
  const username = String(req.body?.username || "").trim();
  const password = String(req.body?.password || "");
  const row = getUserByUsername(username);
  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    return res.status(401).json(apiError(req, "bad_credentials"));
  }
  const user = getUserById(row.id);
  res.json({
    token: signToken(user),
    user: userPublicFields(user),
  });
});

app.get("/api/me", authRequired, (req, res) => {
  res.json(userOwnerFields(req.user));
});

app.get("/api/settings", authRequired, (req, res) => {
  res.json(userOwnerFields(getUserById(req.user.id) || req.user));
});

app.post("/api/settings/avatar", authRequired, async (req, res) => {
  try {
    const contentType = String(req.headers["content-type"] || "");
    let file;
    if (contentType.includes("multipart/form-data")) {
      file = await parseMultipartFile(req);
    } else {
      const buffer = await readRequestBuffer(req);
      file = {
        buffer,
        name: decodeURIComponent(String(req.headers["x-file-name"] || "avatar")),
        mime: String(req.headers["x-file-mime"] || contentType || "image/png"),
      };
    }
    const mime = String(file.mime || "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    if (!AVATAR_MIME_OK.has(mime) || !Buffer.isBuffer(file.buffer)) {
      return res.status(400).json(apiError(req, "avatar_invalid"));
    }
    if (file.buffer.length <= 0 || file.buffer.length > AVATAR_MAX_BYTES) {
      return res.status(400).json(apiError(req, "avatar_invalid"));
    }
    const meta = saveAttachmentBuffer(req.user.id, file.buffer, {
      name: file.name || "avatar",
      mime,
    });
    db.prepare(`UPDATE users SET avatar_sha = ?, avatar_mime = ? WHERE id = ?`).run(
      meta.sha256,
      mime,
      req.user.id
    );
    res.json({
      ok: true,
      user: userOwnerFields(getUserById(req.user.id)),
    });
  } catch (err) {
    const key =
      err && (err.code === "attachment_too_large" || err.code === "attachment_invalid")
        ? err.code === "attachment_too_large"
          ? "attachment_too_large"
          : "avatar_invalid"
        : "server_error";
    res.status(key === "server_error" ? 500 : 400).json(apiError(req, key));
  }
});

app.delete("/api/settings/avatar", authRequired, (req, res) => {
  db.prepare(`UPDATE users SET avatar_sha = NULL, avatar_mime = '' WHERE id = ?`).run(
    req.user.id
  );
  res.json({ ok: true, user: userOwnerFields(getUserById(req.user.id)) });
});

app.get("/api/settings/avatar", authRequired, (req, res) => {
  const user = getUserById(req.user.id) || req.user;
  if (!user || !user.avatar_sha) {
    return res.status(404).json(apiError(req, "attachment_missing"));
  }
  const filePath = userAttachmentPath(user.id, user.avatar_sha);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json(apiError(req, "attachment_missing"));
  }
  res.setHeader("Content-Type", user.avatar_mime || "image/jpeg");
  res.setHeader("Cache-Control", "private, max-age=60");
  fs.createReadStream(filePath).pipe(res);
});

app.get("/api/avatars/:username", (req, res) => {
  const user = getUserByUsername(String(req.params.username || "").trim());
  if (!user || !user.avatar_sha) {
    return res.status(404).json(apiError(req, "attachment_missing"));
  }
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const authed = token
    ? getUserFromAuthJwt(token) || getUserByMcpToken(token)
    : null;
  const allowed =
    Boolean(user.is_public) ||
    (authed && (authed.id === user.id || isAdminUser(authed)));
  if (!allowed) {
    return res.status(404).json(apiError(req, "public_not_found"));
  }
  const filePath = userAttachmentPath(user.id, user.avatar_sha);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json(apiError(req, "attachment_missing"));
  }
  res.setHeader(
    "Content-Type",
    user.avatar_mime || "image/jpeg"
  );
  res.setHeader("Cache-Control", "public, max-age=86400");
  fs.createReadStream(filePath).pipe(res);
});

app.put("/api/settings", authRequired, (req, res) => {
  const user = applyUserSettings(req.user.id, req.body || {});
  res.json(userOwnerFields(user));
});

function rewriteUserSessionTags(userId, rewrites) {
  if (!rewrites.length) return 0;
  const rows = db
    .prepare(
      `SELECT id, tags_json, updated_at FROM sessions WHERE user_id = ? AND deleted = 0`
    )
    .all(userId);
  const stamp = nowIso();
  const update = db.prepare(
    `UPDATE sessions SET tags_json = ?, updated_at = ? WHERE user_id = ? AND id = ?`
  );
  let changed = 0;
  const tx = db.transaction(() => {
    for (const row of rows) {
      let tags = [];
      try {
        tags = JSON.parse(row.tags_json || "[]");
      } catch {
        tags = [];
      }
      const next = rewriteTagList(tags, rewrites);
      if (JSON.stringify(normalizeTagList(tags)) === JSON.stringify(next)) {
        continue;
      }
      update.run(JSON.stringify(next), stamp, userId, row.id);
      changed += 1;
    }
  });
  tx();
  return changed;
}

app.get("/api/tags/catalog", authRequired, (req, res) => {
  const user = getUserById(req.user.id) || req.user;
  const catalog = tagsCatalogFromUser(user);
  res.json({
    catalog,
    paths: catalogPaths(catalog),
  });
});

app.put("/api/tags/catalog", authRequired, (req, res) => {
  const user = getUserById(req.user.id) || req.user;
  const before = tagsCatalogFromUser(user);
  const after = normalizeCatalog(req.body?.catalog ?? req.body?.tagsCatalog);
  const rewrites = catalogPathRewrites(before, after);
  db.prepare(`UPDATE users SET tags_catalog_json = ? WHERE id = ?`).run(
    JSON.stringify(after),
    req.user.id
  );
  const sessionsUpdated = rewriteUserSessionTags(req.user.id, rewrites);
  if (sessionsUpdated > 0) notifyPublicSessionsChanged(req.user.id);
  res.json({
    ok: true,
    catalog: after,
    paths: catalogPaths(after),
    rewrites,
    sessionsUpdated,
  });
});

app.post("/api/mcp/token", authRequired, (req, res) => {
  const action = String(req.body?.action || "rotate");
  if (action === "revoke") {
    db.prepare("UPDATE users SET mcp_token = NULL WHERE id = ?").run(req.user.id);
    return res.json({ ok: true, hasMcpToken: false });
  }
  const token = newMcpToken();
  db.prepare("UPDATE users SET mcp_token = ? WHERE id = ?").run(token, req.user.id);
  res.json({
    ok: true,
    hasMcpToken: true,
    token,
    mcpUrl: `${req.protocol}://${req.get("host")}/mcp`,
  });
});

const mcp = createMcpHandler({
  getUserFromAuth: getUserFromAuthJwt,
  getUserByMcpToken,
  listSessionsForUser,
  listPublicSessionsForUser,
  buildSummary,
  getUserByUsername,
  userPublicFields,
  userOwnerFields,
  toPublicSessionPayload,
  issueMcpToken(userId) {
    const token = newMcpToken();
    db.prepare("UPDATE users SET mcp_token = ? WHERE id = ?").run(token, userId);
    return token;
  },
  revokeMcpToken(userId) {
    db.prepare("UPDATE users SET mcp_token = NULL WHERE id = ?").run(userId);
  },
  updateSettings: applyUserSettings,
});

app.post("/mcp", async (req, res) => {
  try {
    await mcp.handleJsonRpc(req, res, req.body);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: { code: -32603, message: "Internal error" },
        id: null,
      });
    }
  }
});

app.get("/mcp", (_req, res) => {
  res.json({
    name: "ticknote-timeline",
    transport: "streamable-http-json",
    endpoint: "/mcp",
    auth: "Authorization: Bearer <jwt or mcp token>",
    tools: mcp.tools.map((t) => t.name),
  });
});

app.post("/api/sync/push", authRequired, (req, res) => {
  const items = Array.isArray(req.body?.sessions) ? req.body.sessions : [];
  const stamp = nowIso();
  const upsert = db.prepare(`
    INSERT INTO sessions (
      id, user_id, note, details, attachments_json, tags_json, rounds, minutes, device,
      started_at, ended_at, updated_at, deleted, is_private
    ) VALUES (
      @id, @user_id, @note, @details, @attachments_json, @tags_json, @rounds, @minutes, @device,
      @started_at, @ended_at, @updated_at, @deleted, @is_private
    )
    ON CONFLICT(user_id, id) DO UPDATE SET
      note = excluded.note,
      details = excluded.details,
      attachments_json = excluded.attachments_json,
      tags_json = excluded.tags_json,
      rounds = excluded.rounds,
      minutes = excluded.minutes,
      device = excluded.device,
      started_at = excluded.started_at,
      ended_at = excluded.ended_at,
      updated_at = excluded.updated_at,
      deleted = excluded.deleted,
      is_private = excluded.is_private
    WHERE excluded.updated_at >= sessions.updated_at
  `);

  const tx = db.transaction((list) => {
    let accepted = 0;
    const allTags = [];
    for (const raw of list) {
      const session = normalizeSession(raw, stamp);
      if (!session) continue;
      const result = upsert.run({ ...session, user_id: req.user.id });
      if (result.changes > 0) accepted += 1;
      try {
        allTags.push(...JSON.parse(session.tags_json || "[]"));
      } catch {
        /* ignore */
      }
    }
    if (allTags.length) {
      const current = tagsCatalogFromUser(req.user);
      const next = ensureCatalogPaths(current, allTags);
      if (JSON.stringify(current) !== JSON.stringify(next)) {
        db.prepare(`UPDATE users SET tags_catalog_json = ? WHERE id = ?`).run(
          JSON.stringify(next),
          req.user.id
        );
      }
    }
    return accepted;
  });

  const accepted = tx(items);
  if (accepted > 0) notifyPublicSessionsChanged(req.user.id);
  res.json({ ok: true, accepted, total: items.length });
});

app.get("/api/sync/pull", authRequired, (req, res) => {
  const since = String(req.query.since || "").trim();
  // Use >= so the previous response's serverTime boundary is not skipped
  // (SELECT then nowIso() can leave rows with updated_at in that gap).
  // Clients merge by id, so re-fetching the boundary is safe.
  const rows = since
    ? db
        .prepare(
          `SELECT * FROM sessions
           WHERE user_id = ? AND updated_at >= ?
           ORDER BY updated_at ASC`
        )
        .all(req.user.id, since)
    : db
        .prepare(
          `SELECT * FROM sessions
           WHERE user_id = ?
           ORDER BY updated_at ASC`
        )
        .all(req.user.id);
  res.json({ sessions: rows.map(rowToSession), serverTime: nowIso() });
});

app.get("/api/sessions", authRequired, (req, res) => {
  res.json({ sessions: listSessionsForUser(req.user.id).map(rowToSession) });
});

const QUICK_SESSION_DOCS = {
  method: "POST",
  url: "/api/sessions/quick",
  auth: "Authorization: Bearer <MCP token or JWT>",
  contentTypes: ["application/json", "application/x-www-form-urlencoded"],
  notes: [
    "Designed for iOS Shortcuts. MCP tools are unchanged.",
    "If startedAt is empty/omitted, start = latest session endedAt that is <= end/now (future ends ignored).",
    "If endedAt is empty/omitted, end = now (or startedAt + minutes when minutes > 0).",
    "minutes <= 0 / empty is treated as omitted for scheduling (iOS Ask-Number often sends 0).",
  ],
  fields: {
    note: "string — title (aliases: text, title, name)",
    details: "string — body (aliases: detail, body)",
    tags: "string CSV / #a,#b / JSON array (aliases: tag)",
    device: 'string — default "Shortcuts"',
    startedAt: "ISO8601 optional empty (aliases: started_at, start)",
    endedAt: "ISO8601 optional (aliases: ended_at, end)",
    minutes: "number optional — duration minutes (aliases: duration, mins)",
    rounds: "number optional — default 1",
    isPrivate: "bool optional — default false (aliases: is_private, private)",
    id: "string optional — upsert by id; auto-generated if omitted",
    deleted: "bool optional — soft delete",
    attachments: "JSON array optional — already-uploaded attachment metas",
  },
};

app.get("/api/sessions/quick", (_req, res) => {
  res.json(QUICK_SESSION_DOCS);
});

app.post("/api/sessions/quick", authRequired, (req, res) => {
  const input = {
    ...(req.query && typeof req.query === "object" ? req.query : {}),
    ...(req.body && typeof req.body === "object" ? req.body : {}),
  };

  const startRaw = input.startedAt ?? input.started_at ?? input.start;
  const endRaw = input.endedAt ?? input.ended_at ?? input.end;
  const userProvidedStart =
    startRaw != null && String(startRaw).trim() !== "";
  const userProvidedEnd = endRaw != null && String(endRaw).trim() !== "";

  let startedAt = parseOptionalIso(startRaw);
  let endedAt = parseOptionalIso(endRaw);

  if (userProvidedStart && !startedAt) {
    return res.status(400).json(apiError(req, "invalid_time"));
  }
  if (userProvidedEnd && !endedAt) {
    return res.status(400).json(apiError(req, "invalid_time"));
  }

  // iOS Shortcuts "Ask for Number" often yields 0 when left blank — treat as omitted.
  const minutesRaw = parseOptionalNumber(
    input.minutes ?? input.duration ?? input.mins
  );
  const minutesIn =
    minutesRaw != null && minutesRaw > 0 ? minutesRaw : null;
  const roundsIn = parseOptionalNumber(input.rounds ?? input.round);

  if (!endedAt) {
    if (startedAt && minutesIn != null) {
      endedAt = new Date(
        Date.parse(startedAt) + minutesIn * 60000
      ).toISOString();
    } else {
      endedAt = nowIso();
    }
  }

  if (!startedAt) {
    const priorEnd = latestSessionEndIso(req.user.id, endedAt);
    if (priorEnd) {
      startedAt = priorEnd;
    } else if (minutesIn != null) {
      startedAt = new Date(
        Date.parse(endedAt) - minutesIn * 60000
      ).toISOString();
    } else {
      // No history and no duration: default to a 1-minute block ending now.
      startedAt = new Date(Date.parse(endedAt) - 60000).toISOString();
    }
  }

  if (Date.parse(startedAt) > Date.parse(endedAt)) {
    if (!userProvidedStart) {
      // Still nothing usable — fall back to a 1-minute block at end.
      startedAt = new Date(Date.parse(endedAt) - 60000).toISOString();
    } else {
      return res.status(400).json(apiError(req, "invalid_range"));
    }
  }

  let minutes =
    minutesIn != null
      ? Math.round(minutesIn * 10) / 10
      : Math.max(
          0,
          Math.round(
            ((Date.parse(endedAt) - Date.parse(startedAt)) / 60000) * 10
          ) / 10
        );
  // Sub-minute inferred gaps still count as a short block (avoid 0.0 phantoms).
  if (minutesIn == null && minutes < 0.1 && Date.parse(endedAt) > Date.parse(startedAt)) {
    minutes = Math.max(
      0.1,
      Math.round(
        ((Date.parse(endedAt) - Date.parse(startedAt)) / 60000) * 10
      ) / 10
    );
  }
  const rounds =
    roundsIn != null ? Math.max(0, Math.round(roundsIn)) : minutes > 0 ? 1 : 0;

  const note = String(
    input.note ?? input.text ?? input.title ?? input.name ?? ""
  ).trim();
  const details = String(
    input.details ?? input.detail ?? input.body ?? ""
  );
  const device = String(input.device ?? "Shortcuts").trim() || "Shortcuts";
  const tags = parseTagsInput(input.tags ?? input.tag);
  const isPrivate =
    parseOptionalBool(input.isPrivate ?? input.is_private ?? input.private) ===
    true;
  const deleted =
    parseOptionalBool(input.deleted) === true;
  const id =
    String(input.id || "").trim() ||
    `sc_${crypto.randomBytes(10).toString("hex")}`;

  let attachments = input.attachments;
  if (typeof attachments === "string") {
    try {
      attachments = JSON.parse(attachments);
    } catch {
      attachments = [];
    }
  }

  const stamp = nowIso();
  const session = normalizeSession(
    {
      id,
      note,
      details,
      tags,
      attachments,
      rounds,
      minutes,
      device,
      startedAt,
      endedAt,
      updatedAt: stamp,
      deleted,
      isPrivate,
    },
    stamp
  );
  if (!session) {
    return res.status(400).json(apiError(req, "server_error"));
  }

  upsertSessionRow(req.user.id, session);
  const row = db
    .prepare(`SELECT * FROM sessions WHERE user_id = ? AND id = ?`)
    .get(req.user.id, session.id);

  res.json({
    ok: true,
    session: row ? rowToSession(row) : rowToSession({ ...session, user_id: req.user.id }),
    inferred: {
      startedAt: !userProvidedStart,
      endedAt: !userProvidedEnd,
      minutes: minutesIn == null,
      rounds: roundsIn == null,
    },
  });
});

app.get("/api/stats/summary", authRequired, (req, res) => {
  res.json(buildSummary(listSessionsForUser(req.user.id)));
});

/** Attachment index: unique files referenced by the user's sessions. */
app.get("/api/attachments", authRequired, (req, res) => {
  const sessions = listSessionsForUser(req.user.id).map(rowToSession);
  const bySha = new Map();
  for (const session of sessions) {
    for (const att of session.attachments || []) {
      const sha256 = String(att?.sha256 || "")
        .trim()
        .toLowerCase();
      if (!/^[a-f0-9]{64}$/.test(sha256)) continue;
      if (!bySha.has(sha256)) {
        bySha.set(sha256, {
          id: att.id || sha256.slice(0, 12),
          name: att.name || "file",
          mime: att.mime || "application/octet-stream",
          size: Number(att.size) || 0,
          sha256,
          createdAt: att.createdAt || session.startedAt || null,
          sessions: [],
        });
      }
      const entry = bySha.get(sha256);
      if (!entry.sessions.some((s) => s.id === session.id)) {
        entry.sessions.push({
          id: session.id,
          note: session.note,
          startedAt: session.startedAt,
          endedAt: session.endedAt,
          minutes: session.minutes,
          isPrivate: Boolean(session.isPrivate),
        });
      }
      if (!entry.createdAt && att.createdAt) entry.createdAt = att.createdAt;
      if (att.name && entry.name === "file") entry.name = att.name;
      if (att.mime) entry.mime = att.mime;
      if (att.size && !entry.size) entry.size = Number(att.size) || 0;
    }
  }
  const attachments = [...bySha.values()].sort((a, b) => {
    const ta = a.createdAt || a.sessions[0]?.startedAt || "";
    const tb = b.createdAt || b.sessions[0]?.startedAt || "";
    return String(tb).localeCompare(String(ta));
  });
  res.json({ attachments, total: attachments.length });
});

app.post("/api/attachments", authRequired, async (req, res) => {
  try {
    const contentType = String(req.headers["content-type"] || "");
    let file;
    if (contentType.includes("multipart/form-data")) {
      file = await parseMultipartFile(req);
    } else {
      const buffer = await readRequestBuffer(req);
      file = {
        buffer,
        name: decodeURIComponent(
          String(req.headers["x-file-name"] || "file")
        ),
        mime: String(req.headers["x-file-mime"] || "application/octet-stream"),
      };
    }
    const meta = saveAttachmentBuffer(req.user.id, file.buffer, file);
    res.json({ ok: true, attachment: meta });
  } catch (err) {
    const code = err?.code || "server_error";
    const status =
      code === "attachment_too_large"
        ? 413
        : code === "attachment_invalid"
          ? 400
          : 500;
    res.status(status).json(apiError(req, code in API_ERRORS.en ? code : "server_error"));
  }
});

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
  };
  return map[ext] || "application/octet-stream";
}

function attachmentShaParam(req) {
  return String(req.params.sha256 || "")
    .trim()
    .toLowerCase();
}

/** Existence probe for clients that skip re-uploading known blobs. */
app.head("/api/attachments/:sha256", authRequired, (req, res) => {
  const sha256 = attachmentShaParam(req);
  if (!/^[a-f0-9]{64}$/.test(sha256)) {
    return res.status(400).end();
  }
  const filePath = userAttachmentPath(req.user.id, sha256);
  if (!fs.existsSync(filePath)) {
    return res.status(404).end();
  }
  return res.status(200).end();
});

app.get("/api/attachments/:sha256", authRequired, (req, res) => {
  const sha256 = attachmentShaParam(req);
  if (!/^[a-f0-9]{64}$/.test(sha256)) {
    return res.status(400).json(apiError(req, "attachment_invalid"));
  }
  const filePath = userAttachmentPath(req.user.id, sha256);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json(apiError(req, "attachment_missing"));
  }
  const name = String(req.query.name || sha256).replace(/[\r\n"]/g, "");
  const mime = guessMimeFromName(name);
  res.setHeader("Content-Type", mime);
  res.setHeader(
    "Content-Disposition",
    `${mime.startsWith("image/") ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(name)}`
  );
  fs.createReadStream(filePath).pipe(res);
});

function shanghaiDayKey(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

function sessionBelongsToDay(row, day) {
  const when = row.started_at || row.ended_at || row.updated_at;
  return shanghaiDayKey(when) === day;
}

app.get("/api/public/:username", (req, res) => {
  const user = getUserByUsername(String(req.params.username || "").trim());
  if (!user || !user.is_public) {
    return res.status(404).json(apiError(req, "public_not_found"));
  }
  const publicRows = listPublicSessionsForUser(user.id);
  const day = String(req.query.day || "").trim();
  const dayOk = /^\d{4}-\d{2}-\d{2}$/.test(day);
  const profile = userPublicFields(user);
  const summary = buildSummary(publicRows);
  if (!profile.showPublicDevices) {
    summary.devices = [];
  }
  res.json({
    profile,
    summary,
    sessions: toPublicSessionPayload(user, publicRows, {
      day: dayOk ? day : null,
    }),
    day: dayOk ? day : null,
    totalSessions: publicRows.length,
  });
});

/** Live updates for a public page: push `sessions` when blocks are written/synced. */
app.get("/api/public/:username/events", (req, res) => {
  const user = getUserByUsername(String(req.params.username || "").trim());
  if (!user || !user.is_public) {
    return res.status(404).json(apiError(req, "public_not_found"));
  }

  const key = publicSseKey(user.username);
  res.status(200);
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof res.flushHeaders === "function") res.flushHeaders();

  try {
    res.write(`event: ready\ndata: ${JSON.stringify({ ok: true })}\n\n`);
  } catch {
    return;
  }

  let clients = publicSseClients.get(key);
  if (!clients) {
    clients = new Set();
    publicSseClients.set(key, clients);
  }
  clients.add(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(`: ping\n\n`);
    } catch {
      /* closed */
    }
  }, 25000);

  const cleanup = () => {
    clearInterval(heartbeat);
    const set = publicSseClients.get(key);
    if (!set) return;
    set.delete(res);
    if (!set.size) publicSseClients.delete(key);
  };

  req.on("close", cleanup);
  res.on("close", cleanup);
});

app.get("/api/public/:username/attachments/:sha256", (req, res) => {
  const user = getUserByUsername(String(req.params.username || "").trim());
  if (!user || !user.is_public) {
    return res.status(404).json(apiError(req, "public_not_found"));
  }
  const sha256 = String(req.params.sha256 || "")
    .trim()
    .toLowerCase();
  // Private sessions' attachments must not be reachable via the public URL.
  if (!userSessionReferencesAttachment(user.id, sha256, { publicOnly: true })) {
    return res.status(404).json(apiError(req, "attachment_missing"));
  }
  const filePath = userAttachmentPath(user.id, sha256);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json(apiError(req, "attachment_missing"));
  }
  const name = String(req.query.name || sha256).replace(/[\r\n"]/g, "");
  const mime = guessMimeFromName(name);
  res.setHeader("Content-Type", mime);
  res.setHeader(
    "Content-Disposition",
    `inline; filename*=UTF-8''${encodeURIComponent(name)}`
  );
  fs.createReadStream(filePath).pipe(res);
});

app.get("/api/public-users", (_req, res) => {
  const rows = db
    .prepare(
      `SELECT id, username, display_name, bio, is_public, public_title, created_at
       FROM users WHERE is_public = 1
       ORDER BY username COLLATE NOCASE ASC
       LIMIT 100`
    )
    .all();
  res.json({
    users: rows.map((row) => userPublicFields(row)),
  });
});

function sendPage(res, name) {
  res.sendFile(path.join(PUBLIC_DIR, name));
}

app.get("/api/admin/overview", adminRequired, (_req, res) => {
  const users = db.prepare(`SELECT COUNT(*) AS c FROM users`).get().c;
  const sessions = db
    .prepare(`SELECT COUNT(*) AS c FROM sessions WHERE deleted = 0`)
    .get().c;
  const minutes = db
    .prepare(
      `SELECT COALESCE(SUM(minutes), 0) AS m FROM sessions WHERE deleted = 0`
    )
    .get().m;
  const publicUsers = db
    .prepare(`SELECT COUNT(*) AS c FROM users WHERE is_public = 1`)
    .get().c;
  res.json({
    users,
    sessions,
    publicUsers,
    totalMinutes: Math.round((Number(minutes) || 0) * 10) / 10,
    adminUsername: ADMIN_USERNAME,
  });
});

app.get("/api/admin/users", adminRequired, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT ${USER_SELECT_AUTH}
       FROM users
       ORDER BY username COLLATE NOCASE ASC`
    )
    .all();
  res.json({ users: rows.map(adminUserSummary) });
});

app.get("/api/admin/users/:id", adminRequired, (req, res) => {
  const id = Number(req.params.id);
  const row = db
    .prepare(`SELECT ${USER_SELECT_AUTH} FROM users WHERE id = ?`)
    .get(id);
  if (!row) return res.status(404).json(apiError(req, "user_not_found"));
  const sessions = db
    .prepare(
      `SELECT * FROM sessions
       WHERE user_id = ?
       ORDER BY COALESCE(ended_at, started_at, updated_at) DESC
       LIMIT 200`
    )
    .all(id)
    .map(rowToSession);
  res.json({
    user: {
      ...adminUserSummary(row),
      sensitiveWords: sensitiveWordsFromUser(row),
      tagsCatalog: tagsCatalogFromUser(row),
    },
    sessions,
  });
});

app.patch("/api/admin/users/:id", adminRequired, (req, res) => {
  const id = Number(req.params.id);
  const full = db
    .prepare(`SELECT ${USER_SELECT_AUTH} FROM users WHERE id = ?`)
    .get(id);
  if (!full) return res.status(404).json(apiError(req, "user_not_found"));

  const body = req.body || {};
  let username = String(body.username ?? full.username).trim();
  if (!/^[a-zA-Z0-9_\u4e00-\u9fff.-]{2,32}$/.test(username)) {
    return res.status(400).json(apiError(req, "username_invalid"));
  }
  if (isAdminUser(full) && username.toLowerCase() !== ADMIN_USERNAME) {
    return res.status(400).json(apiError(req, "admin_protected"));
  }
  if (!isAdminUser(full) && username.toLowerCase() === ADMIN_USERNAME) {
    return res.status(400).json(apiError(req, "admin_protected"));
  }
  const taken = getUserByUsername(username);
  if (taken && taken.id !== full.id) {
    return res.status(409).json(apiError(req, "username_taken"));
  }

  const displayName = String(body.displayName ?? full.display_name ?? "")
    .trim()
    .slice(0, 40);
  const bio = String(body.bio ?? full.bio ?? "").trim().slice(0, 280);
  const publicTitle = String(body.publicTitle ?? full.public_title ?? "")
    .trim()
    .slice(0, 80);
  const isPublic =
    typeof body.isPublic === "boolean"
      ? body.isPublic
        ? 1
        : 0
      : full.is_public
        ? 1
        : 0;
  const showPublicDevices =
    typeof body.showPublicDevices === "boolean"
      ? body.showPublicDevices
        ? 1
        : 0
      : full.show_public_devices == null
        ? 1
        : full.show_public_devices
          ? 1
          : 0;
  const sensitiveWords = JSON.stringify(
    parseSensitiveWords(
      body.sensitiveWords != null ? body.sensitiveWords : full.sensitive_words
    )
  );

  let passwordHash = full.password_hash;
  if (body.password != null && String(body.password).length) {
    const password = String(body.password);
    if (password.length < 6 || password.length > 72) {
      return res.status(400).json(apiError(req, "password_invalid"));
    }
    passwordHash = bcrypt.hashSync(password, 10);
  }

  db.prepare(
    `UPDATE users SET
       username = ?,
       display_name = ?,
       bio = ?,
       public_title = ?,
       is_public = ?,
       show_public_devices = ?,
       sensitive_words = ?,
       password_hash = ?
     WHERE id = ?`
  ).run(
    username,
    displayName || username,
    bio,
    publicTitle,
    isPublic,
    showPublicDevices,
    sensitiveWords,
    passwordHash,
    id
  );

  const updated = db
    .prepare(`SELECT ${USER_SELECT_AUTH} FROM users WHERE id = ?`)
    .get(id);
  res.json({
    ok: true,
    user: adminUserSummary(updated),
    passwordUpdated: Boolean(body.password && String(body.password).length),
  });
});

app.delete("/api/admin/users/:id", adminRequired, (req, res) => {
  const id = Number(req.params.id);
  const row = db
    .prepare(`SELECT id, username FROM users WHERE id = ?`)
    .get(id);
  if (!row) return res.status(404).json(apiError(req, "user_not_found"));
  if (isAdminUser(row)) {
    return res.status(400).json(apiError(req, "admin_protected"));
  }
  if (row.id === req.user.id) {
    return res.status(400).json(apiError(req, "admin_protected"));
  }
  const tx = db.transaction(() => {
    db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(id);
    db.prepare(`DELETE FROM users WHERE id = ?`).run(id);
  });
  tx();
  res.json({ ok: true, deletedId: id });
});

app.get("/api/admin/users/:id/sessions", adminRequired, (req, res) => {
  const id = Number(req.params.id);
  const exists = db.prepare(`SELECT id FROM users WHERE id = ?`).get(id);
  if (!exists) return res.status(404).json(apiError(req, "user_not_found"));
  const limit = Math.min(1000, Math.max(1, Number(req.query.limit) || 500));
  const rows = db
    .prepare(
      `SELECT * FROM sessions
       WHERE user_id = ?
       ORDER BY COALESCE(ended_at, started_at, updated_at) DESC
       LIMIT ?`
    )
    .all(id, limit);
  res.json({ sessions: rows.map(rowToSession) });
});

app.get("/app", (_req, res) => sendPage(res, "app.html"));
app.get("/m", (_req, res) => sendPage(res, "mobile.html"));
app.get("/mobile", (_req, res) => sendPage(res, "mobile.html"));
app.get("/manage", (_req, res) => sendPage(res, "mobile.html"));
app.get("/stats", (_req, res) => sendPage(res, "insight.html"));
app.get("/settings", (_req, res) => sendPage(res, "settings.html"));
app.get("/attachments", (_req, res) => sendPage(res, "attachments.html"));
app.get("/admin", (_req, res) => sendPage(res, "admin.html"));
app.get("/login", (_req, res) => sendPage(res, "login.html"));
app.get("/guide", (_req, res) => sendPage(res, "guide.html"));
app.get("/:username/public", (req, res, next) => {
  const username = String(req.params.username || "");
  if (
    [
      "api",
      "app",
      "m",
      "mobile",
      "manage",
      "stats",
      "settings",
      "attachments",
      // 注意：不要把 "admin" 放进保留名——否则 /admin/public 会落到首页。
      // /admin 管理页由上方精确路由优先匹配。
      "login",
      "guide",
      "mcp",
      "assets",
      "css",
      "js",
    ].includes(username.toLowerCase())
  ) {
    return next();
  }
  sendPage(res, "public.html");
});

app.use((req, res, next) => {
  if (req.method !== "GET" || req.path.startsWith("/api/")) return next();
  if (req.path.includes(".")) return next();
  sendPage(res, "index.html");
});

app.use((err, req, res, _next) => {
  console.error(err);
  res.status(500).json(apiError(req, "server_error"));
});

app.listen(PORT, HOST, () => {
  console.log(`ticknote-timeline listening on http://${HOST}:${PORT}`);
});
