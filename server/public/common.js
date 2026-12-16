const TOKEN_KEY = "ticknote_timeline_token";

function t(key, vars) {
  if (window.TickNoteI18n && typeof window.TickNoteI18n.t === "function") {
    return window.TickNoteI18n.t(key, vars);
  }
  return key;
}

function getLocale() {
  if (window.TickNoteI18n && typeof window.TickNoteI18n.getLocale === "function") {
    return window.TickNoteI18n.getLocale();
  }
  return "en";
}

function getToken() {
  return localStorage.getItem(TOKEN_KEY) || "";
}

function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function api(path, options = {}) {
  const locale = getLocale();
  const headers = {
    "Content-Type": "application/json",
    "X-TickNote-Locale": locale,
    "Accept-Language": locale === "zh" ? "zh-CN,zh;q=0.9,en;q=0.8" : "en",
    ...(options.headers || {}),
  };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const dictKey = data.errorKey ? `api.${data.errorKey}` : "";
    const hasKey =
      dictKey &&
      (window.TickNoteI18n?.dictionaries?.en?.[dictKey] ||
        window.TickNoteI18n?.dictionaries?.zh?.[dictKey]);
    throw new Error(
      hasKey
        ? t(dictKey)
        : data.error || t("api.request_failed", { status: res.status })
    );
  }
  return data;
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatDuration(minutes) {
  const total = Math.round((Number(minutes) || 0) * 10) / 10;
  if (total < 60) return t("duration.minutes", { n: total });

  const MIN_HOUR = 60;
  const MIN_DAY = 60 * 24;
  const MIN_MONTH = MIN_DAY * 30;
  const MIN_YEAR = MIN_DAY * 365;

  if (total < MIN_DAY) {
    const h = Math.floor(total / MIN_HOUR);
    const m = Math.round((total - h * MIN_HOUR) * 10) / 10;
    return m > 0
      ? t("duration.hours_minutes", { h, m })
      : t("duration.hours", { h });
  }

  if (total < MIN_MONTH) {
    const d = Math.floor(total / MIN_DAY);
    const h = Math.floor((total - d * MIN_DAY) / MIN_HOUR);
    return h > 0
      ? t("duration.days_hours", { d, h })
      : t("duration.days", { d });
  }

  if (total < MIN_YEAR) {
    const mo = Math.floor(total / MIN_MONTH);
    const d = Math.floor((total - mo * MIN_MONTH) / MIN_DAY);
    return d > 0
      ? t("duration.months_days", { mo, d })
      : t("duration.months", { mo });
  }

  const y = Math.floor(total / MIN_YEAR);
  const mo = Math.floor((total - y * MIN_YEAR) / MIN_MONTH);
  return mo > 0
    ? t("duration.years_months", { y, mo })
    : t("duration.years", { y });
}

function formatClock(iso) {
  if (!iso) return t("common.dash");
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return t("common.dash");
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(
    d.getMinutes()
  )}`;
}

function localizeNote(note) {
  const value = String(note || "").trim();
  if (!value || value === "未命名" || value === "Untitled") {
    return t("common.unnamed");
  }
  return value;
}

function localizeDevice(device) {
  const value = String(device || "").trim();
  if (!value || value === "未知设备" || value === "Unknown device") {
    return t("common.unknown_device");
  }
  return value;
}

function renderBars(container, items, nameKey, valueKey) {
  if (!container) return;
  if (!items.length) {
    container.innerHTML = `<div class="muted">${escapeHtml(t("common.no_data"))}</div>`;
    return;
  }
  const max = Math.max(...items.map((i) => Number(i[valueKey]) || 0), 0.1);
  container.innerHTML = items
    .map((item) => {
      const value = Number(item[valueKey]) || 0;
      const pct = Math.max(2, Math.round((value / max) * 100));
      const rawName = String(item[nameKey]);
      const name =
        nameKey === "device" ? localizeDevice(rawName) : rawName;
      return `<div class="bar-row">
        <div class="name">${escapeHtml(name)}</div>
        <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
        <div class="num">${formatDuration(value)}</div>
      </div>`;
    })
    .join("");
}

function renderSummaryCards(container, summary) {
  if (!container) return;
  const cards = [
    [t("summary.total_time"), formatDuration(summary.totalMinutes)],
    [t("summary.sessions"), String(summary.totalSessions)],
    [t("summary.active_days"), String(summary.activeDays)],
    [t("summary.avg_session"), formatDuration(summary.averageMinutes)],
  ];
  container.innerHTML = cards
    .map(
      ([label, value]) =>
        `<article class="card"><div class="label">${escapeHtml(label)}</div><div class="value">${escapeHtml(value)}</div></article>`
    )
    .join("");
}

function formatBytes(size) {
  const n = Math.max(0, Number(size) || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round((n / 1024) * 10) / 10} KB`;
  return `${Math.round((n / (1024 * 1024)) * 10) / 10} MB`;
}

function isImageAttachment(att) {
  if (String(att?.mime || "").startsWith("image/")) return true;
  return /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(String(att?.name || ""));
}

function attachmentUrl(att, { publicUsername } = {}) {
  const sha = encodeURIComponent(att.sha256);
  const name = encodeURIComponent(att.name || "file");
  if (publicUsername) {
    return `/api/public/${encodeURIComponent(publicUsername)}/attachments/${sha}?name=${name}`;
  }
  return `/api/attachments/${sha}?name=${name}`;
}

function renderSessionAttachmentsHtml(session, { publicUsername, authed } = {}) {
  const list = Array.isArray(session.attachments) ? session.attachments : [];
  if (!list.length) return "";
  return `<div class="session-attachments">${list
    .map((att) => {
      const url = attachmentUrl(att, { publicUsername });
      if (isImageAttachment(att) && (publicUsername || !authed)) {
        // Public pages can use <img src>; authed dashboard loads via JS.
        return `<a class="session-attach-image" href="${escapeHtml(
          url
        )}" target="_blank" rel="noopener"><img src="${escapeHtml(
          url
        )}" alt="${escapeHtml(att.name || "")}" loading="lazy" /></a>`;
      }
      if (isImageAttachment(att) && authed) {
        return `<button type="button" class="session-attach-image authed" data-sha="${escapeHtml(
          att.sha256
        )}" data-name="${escapeHtml(att.name || "")}" data-mime="${escapeHtml(
          att.mime || ""
        )}"><span>${escapeHtml(t("common.image"))}</span></button>`;
      }
      if (authed) {
        return `<button type="button" class="session-attach-file authed" data-sha="${escapeHtml(
          att.sha256
        )}" data-name="${escapeHtml(att.name || "")}">${escapeHtml(
          att.name || "file"
        )} · ${escapeHtml(formatBytes(att.size))}</button>`;
      }
      return `<a class="session-attach-file" href="${escapeHtml(
        url
      )}" target="_blank" rel="noopener">${escapeHtml(att.name || "file")} · ${escapeHtml(
        formatBytes(att.size)
      )}</a>`;
    })
    .join("")}</div>`;
}

/**
 * @param {object} [options]
 * @param {string} [options.publicUsername] public page owner — enables public attachment URLs
 * @param {boolean} [options.editable] dashboard mode — clickable rows
 * @param {boolean} [options.authed] logged-in image buttons (fetch with token)
 * @param {string} [options.query] client-side search over note/details/device
 * @param {number} [options.limit] max rows to render (default 80)
 */
function renderSessions(container, sessions, countEl, options = {}) {
  if (!container) return;
  const query = String(options.query || "")
    .trim()
    .toLowerCase();
  let list = Array.isArray(sessions) ? sessions : [];
  if (query) {
    list = list.filter((s) => {
      const hay = [
        s.note,
        s.details,
        s.device,
        ...(Array.isArray(s.tags) ? s.tags : []),
      ]
        .map((v) => String(v || "").toLowerCase())
        .join("\n");
      return hay.includes(query);
    });
  }
  const limit =
    typeof options.limit === "number" && options.limit > 0
      ? options.limit
      : query
        ? 500
        : 80;
  if (countEl) {
    countEl.textContent = query
      ? t("common.sessions_filtered", { shown: Math.min(list.length, limit), n: list.length })
      : t("common.sessions_count", { n: sessions.length });
  }
  if (!list.length) {
    container.innerHTML = `<div class="muted">${escapeHtml(
      query ? t("common.no_search_results") : t("common.no_sessions")
    )}</div>`;
    return;
  }
  const { publicUsername, editable, authed } = options;
  container.innerHTML = list
    .slice(0, limit)
    .map((s) => {
      const details = String(s.details || "").trim();
      const detailsHtml = details
        ? `<div class="session-details">${escapeHtml(details)}</div>`
        : "";
      const attachHtml = renderSessionAttachmentsHtml(s, {
        publicUsername,
        authed: Boolean(authed),
      });
      const openAttr = editable
        ? ` data-session-id="${escapeHtml(s.id)}" tabindex="0" role="button"`
        : "";
      const privateBadge = s.isPrivate
        ? `<span class="session-private-badge">${escapeHtml(
            t("common.private_badge")
          )}</span>`
        : "";
      const tags = Array.isArray(s.tags) ? s.tags : [];
      const tagsHtml = tags.length
        ? `<div class="session-tags">${tags
            .map((tag) => `<span class="session-tag">#${escapeHtml(tag)}</span>`)
            .join("")}</div>`
        : "";
      return `<article class="session${editable ? " session-editable" : ""}${
        details || (s.attachments || []).length || tags.length ? " has-blog" : ""
      }${s.isPrivate ? " is-private" : ""}"${openAttr}>
        <div class="meta">${formatClock(s.endedAt || s.startedAt)}</div>
        <div class="mins">${formatDuration(s.minutes)}</div>
        <div class="note">${privateBadge}${escapeHtml(localizeNote(s.note))}${
          s.device
            ? `<div class="meta">${escapeHtml(localizeDevice(s.device))}</div>`
            : ""
        }${tagsHtml}${detailsHtml}${attachHtml}</div>
      </article>`;
    })
    .join("");
}

async function uploadAttachmentFile(file) {
  const locale = getLocale();
  const headers = {
    "X-TickNote-Locale": locale,
    "Accept-Language": locale === "zh" ? "zh-CN,zh;q=0.9,en;q=0.8" : "en",
    "Content-Type": "application/octet-stream",
    "X-File-Name": encodeURIComponent(file.name || "file"),
    "X-File-Mime": file.type || "application/octet-stream",
  };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch("/api/attachments", {
    method: "POST",
    headers,
    body: file,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || t("api.request_failed", { status: res.status }));
  }
  return data.attachment;
}

async function fetchAttachmentBlob(sha256, name) {
  const locale = getLocale();
  const headers = {
    "X-TickNote-Locale": locale,
  };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const q = name ? `?name=${encodeURIComponent(name)}` : "";
  const res = await fetch(`/api/attachments/${encodeURIComponent(sha256)}${q}`, {
    headers,
  });
  if (!res.ok) throw new Error(t("api.request_failed", { status: res.status }));
  return res.blob();
}

async function requireAuthOrRedirect() {
  if (!getToken()) {
    location.href = "/login";
    return null;
  }
  try {
    return await api("/api/me");
  } catch {
    setToken("");
    location.href = "/login";
    return null;
  }
}

function wireLogout(btn) {
  if (!btn) return;
  if (btn.dataset.logoutBound) return;
  btn.dataset.logoutBound = "1";
  btn.addEventListener("click", () => {
    setToken("");
    location.href = "/";
  });
}

async function fetchMeQuiet() {
  if (!getToken()) return null;
  try {
    return await api("/api/me");
  } catch {
    setToken("");
    return null;
  }
}

async function fillUserChip(el, me) {
  if (!el || !me) return;
  const name = me.displayName || me.username || "";
  const initial = String(name).trim().slice(0, 1).toUpperCase() || "?";
  if (!el.getAttribute("href")) el.href = "/settings";
  el.classList.remove("hidden");
  el.innerHTML = `
    <span class="user-chip-avatar" aria-hidden="true">${escapeHtml(initial)}</span>
    <span class="user-chip-meta">
      <strong>${escapeHtml(name)}</strong>
      <span>${escapeHtml(t("attachments.open_settings"))}</span>
    </span>`;
  el.setAttribute(
    "aria-label",
    t("attachments.user_settings_aria", { name })
  );
  if (!(me.hasAvatar || me.avatarUrl)) return;
  try {
    const token = getToken();
    const res = await fetch(`/api/settings/avatar?t=${Date.now()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const slot = el.querySelector(".user-chip-avatar");
    if (!slot) return;
    slot.innerHTML = `<img class="user-chip-avatar-img" src="${url}" alt="" />`;
  } catch {
    /* keep initial */
  }
}

/**
 * 顶栏登录态：显示 [data-auth-user] / 隐藏 [data-auth-guest]，填充 [data-user-chip]。
 * @param {{ me?: object|null }} [options]
 */
async function syncAuthChrome(options = {}) {
  const me =
    options.me !== undefined ? options.me : await fetchMeQuiet();
  const loggedIn = Boolean(me);

  document.querySelectorAll("[data-auth-guest]").forEach((el) => {
    el.classList.toggle("hidden", loggedIn);
  });
  document.querySelectorAll("[data-auth-user]").forEach((el) => {
    el.classList.toggle("hidden", !loggedIn);
  });
  document.querySelectorAll("[data-user-chip]").forEach((el) => {
    if (loggedIn) fillUserChip(el, me);
    else el.classList.add("hidden");
  });
  document.querySelectorAll("[data-public-link]").forEach((el) => {
    if (loggedIn && me.isPublic && me.publicUrl) {
      el.href = me.publicUrl;
      el.classList.remove("hidden");
    } else {
      el.classList.add("hidden");
    }
  });

  const isAdmin = loggedIn && Boolean(me.isAdmin);
  document.querySelectorAll("[data-auth-admin]").forEach((el) => {
    el.classList.toggle("hidden", !isAdmin);
  });

  document.querySelectorAll("#logoutBtn, [data-logout]").forEach((btn) => {
    wireLogout(btn);
  });

  return me;
}

/** Allow full-day blocks (e.g. imported 时间块 sleep). */
const TN_STATS_MAX_MINUTES = 24 * 60;

function tnPad2(n) {
  return String(n).padStart(2, "0");
}

function tnDayKey(date) {
  return `${date.getFullYear()}-${tnPad2(date.getMonth() + 1)}-${tnPad2(
    date.getDate()
  )}`;
}

function tnAddDays(date, n) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() + n);
  return d;
}

function tnMondayOf(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

function tnParseDayKey(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ""));
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

function tnSessionDate(session) {
  const d = new Date(
    session?.endedAt || session?.startedAt || session?.updatedAt || ""
  );
  return Number.isNaN(d.getTime()) ? null : d;
}

function tnHeatLevel(minutes) {
  if (minutes <= 0) return 0;
  if (minutes < 30) return 1;
  if (minutes < 90) return 2;
  if (minutes < 180) return 3;
  return 4;
}

/**
 * @param {object[]} sessions
 * @param {object} [opts]
 * @param {string|null} [opts.from] YYYY-MM-DD inclusive
 * @param {string|null} [opts.to] YYYY-MM-DD inclusive
 * @param {string} [opts.device] exact device match; empty = all
 * @param {string} [opts.tagPrefix] tag path prefix (生活 matches 生活/睡觉)
 * @param {boolean} [opts.includePrivate=true]
 * @param {number} [opts.maxMinutes]
 */
function filterSessions(sessions, opts = {}) {
  const list = Array.isArray(sessions) ? sessions : [];
  const from = opts.from || null;
  const to = opts.to || null;
  const device = String(opts.device || "").trim();
  const tagPrefix = String(opts.tagPrefix || "").trim();
  const includePrivate = opts.includePrivate !== false;
  const maxMinutes =
    typeof opts.maxMinutes === "number" ? opts.maxMinutes : TN_STATS_MAX_MINUTES;

  return list.filter((session) => {
    const minutes = Number(session.minutes) || 0;
    if (minutes <= 0 || minutes > maxMinutes) return false;
    if (!includePrivate && session.isPrivate) return false;
    if (device && String(session.device || "").trim() !== device) return false;
    if (tagPrefix) {
      const tags = Array.isArray(session.tags) ? session.tags : [];
      const hit = tags.some((tag) => {
        const t = String(tag || "");
        return t === tagPrefix || t.startsWith(`${tagPrefix}/`);
      });
      if (!hit) return false;
    }
    const when = tnSessionDate(session);
    if (!when) return !from && !to;
    const key = tnDayKey(when);
    if (from && key < from) return false;
    if (to && key > to) return false;
    return true;
  });
}

function summarizeSessions(sessions, opts = {}) {
  const maxMinutes =
    typeof opts.maxMinutes === "number" ? opts.maxMinutes : TN_STATS_MAX_MINUTES;
  const byDay = new Map();
  const byDevice = new Map();
  const byHour = Array.from({ length: 24 }, () => 0);
  let totalMinutes = 0;
  let totalSessions = 0;
  for (const session of sessions) {
    const minutes = Number(session.minutes) || 0;
    if (minutes <= 0 || minutes > maxMinutes) continue;
    totalMinutes += minutes;
    totalSessions += 1;
    const when = tnSessionDate(session);
    if (when) {
      const key = tnDayKey(when);
      byDay.set(key, (byDay.get(key) || 0) + minutes);
      byHour[when.getHours()] += minutes;
    }
    const device = session.device || "";
    byDevice.set(device, (byDevice.get(device) || 0) + minutes);
  }
  const round = (n) => Math.round(n * 10) / 10;
  const activeDays = byDay.size;
  return {
    totalSessions,
    totalMinutes: round(totalMinutes),
    averageMinutes: totalSessions ? round(totalMinutes / totalSessions) : 0,
    avgPerActiveDay: activeDays ? round(totalMinutes / activeDays) : 0,
    activeDays,
    days: [...byDay.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, minutes]) => ({ date, minutes: round(minutes) })),
    devices: [...byDevice.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([device, minutes]) => ({ device, minutes: round(minutes) })),
    hours: byHour.map((minutes, hour) => ({
      hour,
      minutes: round(minutes),
    })),
    byDay,
  };
}

function summarizeByTag(sessions, opts = {}) {
  const maxMinutes =
    typeof opts.maxMinutes === "number" ? opts.maxMinutes : TN_STATS_MAX_MINUTES;
  const byTag = new Map();
  const byRoot = new Map();
  let untagged = 0;
  for (const session of sessions) {
    const minutes = Number(session.minutes) || 0;
    if (minutes <= 0 || minutes > maxMinutes) continue;
    const tags = Array.isArray(session.tags) ? session.tags : [];
    if (!tags.length) {
      untagged += minutes;
      continue;
    }
    for (const tag of tags) {
      const path = String(tag || "").trim();
      if (!path) continue;
      byTag.set(path, (byTag.get(path) || 0) + minutes);
      const root = path.split("/")[0];
      byRoot.set(root, (byRoot.get(root) || 0) + minutes);
    }
  }
  const round = (n) => Math.round(n * 10) / 10;
  return {
    tags: [...byTag.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([tag, minutes]) => ({ tag, minutes: round(minutes) })),
    roots: [...byRoot.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([tag, minutes]) => ({ tag, minutes: round(minutes) })),
    untagged: round(untagged),
  };
}

function summarizeByMonth(sessions, opts = {}) {
  const maxMinutes =
    typeof opts.maxMinutes === "number" ? opts.maxMinutes : TN_STATS_MAX_MINUTES;
  const byMonth = new Map();
  for (const session of sessions) {
    const minutes = Number(session.minutes) || 0;
    if (minutes <= 0 || minutes > maxMinutes) continue;
    const when = tnSessionDate(session);
    if (!when) continue;
    const key = `${when.getFullYear()}-${tnPad2(when.getMonth() + 1)}`;
    byMonth.set(key, (byMonth.get(key) || 0) + minutes);
  }
  const round = (n) => Math.round(n * 10) / 10;
  return [...byMonth.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, minutes]) => ({ month, minutes: round(minutes) }));
}

/** 7 weekdays (Mon=0) × 24 hours → minutes */
function hourWeekMatrix(sessions, opts = {}) {
  const maxMinutes =
    typeof opts.maxMinutes === "number" ? opts.maxMinutes : TN_STATS_MAX_MINUTES;
  const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  for (const session of sessions) {
    const minutes = Number(session.minutes) || 0;
    if (minutes <= 0 || minutes > maxMinutes) continue;
    const when = tnSessionDate(session);
    if (!when) continue;
    const dow = (when.getDay() + 6) % 7;
    grid[dow][when.getHours()] += minutes;
  }
  const round = (n) => Math.round(n * 10) / 10;
  return grid.map((row) => row.map(round));
}

function listDevices(sessions) {
  const set = new Set();
  for (const session of sessions || []) {
    const d = String(session.device || "").trim();
    if (d) set.add(d);
  }
  return [...set].sort((a, b) => a.localeCompare(b, "zh"));
}

function listTagPaths(sessions) {
  const set = new Set();
  for (const session of sessions || []) {
    for (const tag of session.tags || []) {
      const path = String(tag || "").trim();
      if (!path) continue;
      set.add(path);
      const parts = path.split("/");
      for (let i = 1; i < parts.length; i += 1) {
        set.add(parts.slice(0, i).join("/"));
      }
    }
  }
  return [...set].sort((a, b) => a.localeCompare(b, "zh"));
}
