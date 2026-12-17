const { net } = require("electron");

const DEFAULT_API_BASE = "https://timeline.wangyang.wiki";

function notifyContact(onServerContact) {
  if (typeof onServerContact === "function") {
    try {
      onServerContact();
    } catch {
      // ignore UI hooks
    }
  }
}

function requestJson(
  baseUrl,
  method,
  pathName,
  { token, body, locale, onServerContact } = {}
) {
  const url = new URL(pathName, baseUrl.replace(/\/$/, "/") );
  return new Promise((resolve, reject) => {
    const req = net.request({
      method,
      url: url.toString(),
    });
    req.setHeader("Content-Type", "application/json");
    if (token) req.setHeader("Authorization", `Bearer ${token}`);
    if (locale) req.setHeader("X-TickNote-Locale", locale);

    let raw = "";
    req.on("response", (res) => {
      // Any HTTP response counts as "talked to server" (not only data sync success).
      notifyContact(onServerContact);
      res.on("data", (chunk) => {
        raw += chunk.toString();
      });
      res.on("end", () => {
        let data = {};
        try {
          data = raw ? JSON.parse(raw) : {};
        } catch {
          data = { error: raw || "Invalid response" };
        }
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(data);
        } else {
          reject(
            new Error(
              data.error ||
                data.errorKey ||
                `Request failed (${res.statusCode})`
            )
          );
        }
      });
    });
    req.on("error", reject);
    if (body !== undefined) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

function requestBinary(
  baseUrl,
  method,
  pathName,
  { token, body, headers = {}, locale, onServerContact } = {}
) {
  const url = new URL(pathName, baseUrl.replace(/\/$/, "/"));
  return new Promise((resolve, reject) => {
    const req = net.request({
      method,
      url: url.toString(),
    });
    if (token) req.setHeader("Authorization", `Bearer ${token}`);
    if (locale) req.setHeader("X-TickNote-Locale", locale);
    for (const [key, value] of Object.entries(headers)) {
      if (value != null) req.setHeader(key, String(value));
    }

    const chunks = [];
    req.on("response", (res) => {
      notifyContact(onServerContact);
      res.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
      res.on("end", () => {
        const buffer = Buffer.concat(chunks);
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve({ buffer, statusCode: res.statusCode, headers: res.headers });
          return;
        }
        let message = `Request failed (${res.statusCode})`;
        try {
          const data = JSON.parse(buffer.toString("utf8"));
          message = data.error || data.errorKey || message;
        } catch {
          // ignore
        }
        reject(new Error(message));
      });
    });
    req.on("error", reject);
    if (body !== undefined) {
      req.write(Buffer.isBuffer(body) ? body : Buffer.from(body));
    }
    req.end();
  });
}

function createAccountClient(getState) {
  async function api(method, pathName, options = {}) {
    const { apiBase, token, locale, onServerContact } = getState();
    return requestJson(apiBase || DEFAULT_API_BASE, method, pathName, {
      token: options.withAuth === false ? null : token,
      body: options.body,
      locale: locale || "en",
      onServerContact,
    });
  }

  return {
    DEFAULT_API_BASE,
    register(username, password) {
      return api("POST", "/api/auth/register", {
        withAuth: false,
        body: { username, password },
      });
    },
    login(username, password) {
      return api("POST", "/api/auth/login", {
        withAuth: false,
        body: { username, password },
      });
    },
    me() {
      return api("GET", "/api/me");
    },
    getTagsCatalog() {
      return api("GET", "/api/tags/catalog");
    },
    putTagsCatalog(catalog) {
      return api("PUT", "/api/tags/catalog", { body: { catalog } });
    },
    push(sessions) {
      return api("POST", "/api/sync/push", { body: { sessions } });
    },
    pull(since) {
      const q = since ? `?since=${encodeURIComponent(since)}` : "";
      return api("GET", `/api/sync/pull${q}`);
    },
    /** Cheap existence probe — avoids re-uploading bytes the server already has. */
    async attachmentExists(sha256) {
      const hash = String(sha256 || "")
        .trim()
        .toLowerCase();
      if (!/^[a-f0-9]{64}$/.test(hash)) return false;
      const { apiBase, token, locale, onServerContact } = getState();
      const url = new URL(
        `/api/attachments/${encodeURIComponent(hash)}`,
        (apiBase || DEFAULT_API_BASE).replace(/\/$/, "/")
      );
      return new Promise((resolve, reject) => {
        const req = net.request({ method: "HEAD", url: url.toString() });
        if (token) req.setHeader("Authorization", `Bearer ${token}`);
        if (locale) req.setHeader("X-TickNote-Locale", locale || "en");
        req.on("response", (res) => {
          notifyContact(onServerContact);
          res.on("data", () => {});
          res.on("end", () => {
            resolve(res.statusCode >= 200 && res.statusCode < 300);
          });
        });
        req.on("error", reject);
        req.end();
      });
    },
    async uploadAttachment(buffer, { name, mime } = {}) {
      const { apiBase, token, locale, onServerContact } = getState();
      const result = await requestBinary(
        apiBase || DEFAULT_API_BASE,
        "POST",
        "/api/attachments",
        {
          token,
          locale: locale || "en",
          onServerContact,
          body: buffer,
          headers: {
            "Content-Type": "application/octet-stream",
            "X-File-Name": encodeURIComponent(name || "file"),
            "X-File-Mime": mime || "application/octet-stream",
          },
        }
      );
      try {
        return JSON.parse(result.buffer.toString("utf8"));
      } catch {
        throw new Error("Invalid attachment upload response");
      }
    },
    async downloadAttachment(sha256, name) {
      const { apiBase, token, locale, onServerContact } = getState();
      const q = name ? `?name=${encodeURIComponent(name)}` : "";
      const result = await requestBinary(
        apiBase || DEFAULT_API_BASE,
        "GET",
        `/api/attachments/${encodeURIComponent(sha256)}${q}`,
        { token, locale: locale || "en", onServerContact }
      );
      return result.buffer;
    },
  };
}

function sessionStamp(session) {
  if (!session) return "";
  return String(
    session.updatedAt || session.endedAt || session.startedAt || ""
  );
}

/**
 * Sessions changed since the last successful push cursor.
 * When `sincePushAt` is empty, returns all sessions (first push / migration).
 */
function selectSessionsToPush(sessions, sincePushAt) {
  const list = Array.isArray(sessions) ? sessions : [];
  const since = String(sincePushAt || "").trim();
  if (!since) return list.slice();
  return list.filter((session) => {
    const stamp = sessionStamp(session);
    // Missing stamp: treat as dirty so it is not stranded locally.
    return !stamp || stamp > since;
  });
}

/** Max ISO-ish stamp among sessions (lexicographic for standard ISO-8601). */
function maxSessionStamp(sessions) {
  let max = "";
  for (const session of sessions || []) {
    const stamp = sessionStamp(session);
    if (stamp && stamp > max) max = stamp;
  }
  return max;
}

function mergeDetailsPreferPresent(a, b) {
  const da = String(a || "").trim();
  const db = String(b || "").trim();
  if (!da) return String(b || "");
  if (!db) return String(a || "");
  if (da === db) return String(a || "");
  return `${da}\n${db}`;
}

function mergeAttachmentLists(a, b) {
  const out = [];
  const seen = new Set();
  for (const raw of [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]) {
    if (!raw || typeof raw !== "object") continue;
    const sha256 = String(raw.sha256 || "")
      .trim()
      .toLowerCase();
    if (!sha256 || seen.has(sha256)) continue;
    seen.add(sha256);
    out.push(raw);
  }
  return out.slice(0, 40);
}

function rangeMs(session) {
  const start = new Date(session?.startedAt || session?.endedAt || 0).getTime();
  const end = new Date(session?.endedAt || session?.startedAt || 0).getTime();
  return {
    start: Number.isFinite(start) ? start : 0,
    end: Number.isFinite(end) ? end : 0,
  };
}

/** Prefer the chronologically newer row, but never drop blog content or shrink an overlapping span. */
function mergeLiveSessionPair(local, remote) {
  const localUpdated = sessionStamp(local);
  const remoteUpdated = sessionStamp(remote);
  const remoteWins = String(remoteUpdated) > String(localUpdated);
  const primary = remoteWins ? remote : local;
  const secondary = remoteWins ? local : remote;

  const p = rangeMs(primary);
  const s = rangeMs(secondary);
  const p0 = Math.min(p.start, p.end);
  const p1 = Math.max(p.start, p.end);
  const s0 = Math.min(s.start, s.end);
  const s1 = Math.max(s.start, s.end);
  const slack = 30 * 60 * 1000;
  const overlapOrTouch = p0 <= s1 + slack && s0 <= p1 + slack;

  let startedAt = primary.startedAt || null;
  let endedAt = primary.endedAt || null;
  // Pull/push races often replay a shorter pre-merge copy. Keep the union when
  // both sides describe the same contiguous block so the row does not shrink
  // (and later re-expand) every sync tick.
  if (overlapOrTouch && secondary?.startedAt && secondary?.endedAt) {
    const union0 = Math.min(p0, s0);
    const union1 = Math.max(p1, s1);
    if (union1 > union0) {
      startedAt = new Date(union0).toISOString();
      endedAt = new Date(union1).toISOString();
    }
  }

  const startMs = new Date(startedAt || 0).getTime();
  const endMs = new Date(endedAt || 0).getTime();
  const minutes =
    Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs
      ? Math.round(((endMs - startMs) / 60_000) * 10) / 10
      : Math.max(0, Number(primary.minutes) || Number(secondary.minutes) || 0);

  return {
    id: primary.id,
    note: String(primary.note || secondary.note || "").trim() || primary.note,
    details: mergeDetailsPreferPresent(primary.details, secondary.details),
    attachments: mergeAttachmentLists(primary.attachments, secondary.attachments),
    rounds: Math.max(
      0,
      Number(primary.rounds) || 0,
      Number(secondary.rounds) || 0
    ),
    minutes,
    device: String(primary.device || secondary.device || "").trim(),
    startedAt,
    endedAt,
    updatedAt:
      String(remoteUpdated) >= String(localUpdated)
        ? remote.updatedAt || remoteUpdated || localUpdated
        : local.updatedAt || localUpdated || remoteUpdated,
    deleted: false,
    // Prefer the newer side's flag; if missing (older clients), keep the other.
    isPrivate: Object.prototype.hasOwnProperty.call(primary, "isPrivate")
      ? Boolean(primary.isPrivate)
      : Boolean(secondary.isPrivate),
    tags: Array.isArray(primary.tags)
      ? primary.tags
      : Array.isArray(secondary.tags)
        ? secondary.tags
        : [],
  };
}

function mergeSessions(localSessions, remoteSessions) {
  const map = new Map();
  for (const session of localSessions || []) {
    if (!session?.id) continue;
    map.set(session.id, {
      ...session,
      updatedAt:
        session.updatedAt || session.endedAt || session.startedAt || null,
    });
  }
  for (const remote of remoteSessions || []) {
    if (!remote?.id) continue;
    const local = map.get(remote.id);
    const remoteUpdated = sessionStamp(remote);
    const localUpdated = sessionStamp(local);

    // Cloud tombstone: drop or keep a local delete marker.
    if (remote.deleted) {
      if (!local || String(remoteUpdated) >= String(localUpdated)) {
        map.set(remote.id, {
          id: remote.id,
          note: remote.note || local?.note || "",
          details: "",
          attachments: [],
          tags: [],
          rounds: 0,
          minutes: 0,
          device: remote.device || local?.device || "",
          startedAt: remote.startedAt || local?.startedAt || null,
          endedAt: remote.endedAt || local?.endedAt || null,
          updatedAt: remote.updatedAt || remoteUpdated || new Date().toISOString(),
          deleted: true,
        });
      }
      continue;
    }

    // Local merge already deleted this id — don't let an older cloud copy revive it.
    if (local?.deleted && String(localUpdated) >= String(remoteUpdated)) {
      continue;
    }

    if (!local) {
      map.set(remote.id, {
        id: remote.id,
        note: remote.note,
        details: remote.details != null ? remote.details : "",
        attachments: Array.isArray(remote.attachments) ? remote.attachments : [],
        tags: Array.isArray(remote.tags) ? remote.tags : [],
        rounds: remote.rounds,
        minutes: remote.minutes,
        device: remote.device || "",
        startedAt: remote.startedAt || null,
        endedAt: remote.endedAt || null,
        updatedAt: remote.updatedAt || remote.endedAt || null,
        deleted: false,
        isPrivate: Boolean(remote.isPrivate),
      });
      continue;
    }

    // Same id on both sides: field-level merge so a newer-but-incomplete
    // remote copy cannot wipe local details or oscillate time ranges.
    map.set(remote.id, mergeLiveSessionPair(local, remote));
  }
  return [...map.values()].sort((a, b) => {
    const ta = new Date(a.endedAt || a.startedAt || 0).getTime();
    const tb = new Date(b.endedAt || b.startedAt || 0).getTime();
    return tb - ta;
  });
}

/** Recent foreign sessions that should force local timer restart (avoid overlap). */
const REMOTE_TIMER_RESTART_WINDOW_MS = 15 * 60 * 1000;

function findRecentForeignSessions(
  localSessions,
  remoteSessions,
  { myDevice, windowMs = REMOTE_TIMER_RESTART_WINDOW_MS } = {}
) {
  const localIds = new Set(
    (localSessions || []).map((s) => s && s.id).filter(Boolean)
  );
  const cutoff = Date.now() - Math.max(60_000, Number(windowMs) || REMOTE_TIMER_RESTART_WINDOW_MS);
  const mine = String(myDevice || "").trim();
  return (remoteSessions || []).filter((remote) => {
    if (!remote?.id || remote.deleted) return false;
    if (localIds.has(remote.id)) return false;
    const device = String(remote.device || "").trim();
    // Require a concrete foreign device label. Empty/missing device used to
    // count as "peer" and clear the live draft on every sync tick.
    if (!device) return false;
    if (mine && device === mine) return false;
    const stamp = new Date(
      remote.endedAt || remote.updatedAt || remote.startedAt || 0
    ).getTime();
    return Number.isFinite(stamp) && stamp >= cutoff;
  });
}

module.exports = {
  DEFAULT_API_BASE,
  REMOTE_TIMER_RESTART_WINDOW_MS,
  createAccountClient,
  mergeSessions,
  findRecentForeignSessions,
  sessionStamp,
  selectSessionsToPush,
  maxSessionStamp,
};
