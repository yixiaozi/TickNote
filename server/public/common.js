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
  btn.addEventListener("click", () => {
    setToken("");
    location.href = "/";
  });
}
