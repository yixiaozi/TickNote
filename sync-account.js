const { net } = require("electron");

const DEFAULT_API_BASE = "https://timeline.wangyang.wiki";

function requestJson(baseUrl, method, pathName, { token, body, locale } = {}) {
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
  { token, body, headers = {}, locale } = {}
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
    const { apiBase, token, locale } = getState();
    return requestJson(apiBase || DEFAULT_API_BASE, method, pathName, {
      token: options.withAuth === false ? null : token,
      body: options.body,
      locale: locale || "en",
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
    push(sessions) {
      return api("POST", "/api/sync/push", { body: { sessions } });
    },
    pull(since) {
      const q = since ? `?since=${encodeURIComponent(since)}` : "";
      return api("GET", `/api/sync/pull${q}`);
    },
    async uploadAttachment(buffer, { name, mime } = {}) {
      const { apiBase, token, locale } = getState();
      const result = await requestBinary(
        apiBase || DEFAULT_API_BASE,
        "POST",
        "/api/attachments",
        {
          token,
          locale: locale || "en",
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
      const { apiBase, token, locale } = getState();
      const q = name ? `?name=${encodeURIComponent(name)}` : "";
      const result = await requestBinary(
        apiBase || DEFAULT_API_BASE,
        "GET",
        `/api/attachments/${encodeURIComponent(sha256)}${q}`,
        { token, locale: locale || "en" }
      );
      return result.buffer;
    },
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
    const remoteUpdated = remote.updatedAt || remote.endedAt || "";
    const localUpdated =
      (local && (local.updatedAt || local.endedAt || local.startedAt)) || "";

    // Cloud tombstone: drop or keep a local delete marker.
    if (remote.deleted) {
      if (!local || String(remoteUpdated) >= String(localUpdated)) {
        map.set(remote.id, {
          id: remote.id,
          note: remote.note || local?.note || "",
          details: "",
          attachments: [],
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

    if (!local || String(remoteUpdated) > String(localUpdated)) {
      map.set(remote.id, {
        id: remote.id,
        note: remote.note,
        details: remote.details != null ? remote.details : local?.details || "",
        attachments: Array.isArray(remote.attachments)
          ? remote.attachments
          : local?.attachments || [],
        rounds: remote.rounds,
        minutes: remote.minutes,
        device: remote.device || "",
        startedAt: remote.startedAt || null,
        endedAt: remote.endedAt || null,
        updatedAt: remote.updatedAt || remote.endedAt || null,
        deleted: false,
      });
    }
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
    if (mine && device && device === mine) return false;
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
};
