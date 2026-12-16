const welcome = document.getElementById("welcome");
const summaryCards = document.getElementById("summaryCards");
const dayChart = document.getElementById("dayChart");
const hourChart = document.getElementById("hourChart");
const deviceChart = document.getElementById("deviceChart");
const sessionList = document.getElementById("sessionList");
const sessionCount = document.getElementById("sessionCount");
const sessionSearch = document.getElementById("sessionSearch");
const refreshBtn = document.getElementById("refreshBtn");
const logoutBtn = document.getElementById("logoutBtn");
const publicLink = document.getElementById("publicLink");
const statsFold = document.getElementById("statsFold");
const statsFoldToggle = document.getElementById("statsFoldToggle");
const detailOverlay = document.getElementById("detailOverlay");
const detailTitle = document.getElementById("detailTitle");
const detailMeta = document.getElementById("detailMeta");
const detailNoteInput = document.getElementById("detailNoteInput");
const detailBodyInput = document.getElementById("detailBodyInput");
const detailStartedInput = document.getElementById("detailStartedInput");
const detailEndedInput = document.getElementById("detailEndedInput");
const detailMinutesInput = document.getElementById("detailMinutesInput");
const detailDeviceInput = document.getElementById("detailDeviceInput");
const detailPrivateInput = document.getElementById("detailPrivateInput");
const detailAttachList = document.getElementById("detailAttachList");
const detailCloseBtn = document.getElementById("detailCloseBtn");
const detailFileInput = document.getElementById("detailFileInput");
const detailSaveBtn = document.getElementById("detailSaveBtn");
const detailDeleteBtn = document.getElementById("detailDeleteBtn");
const detailSaveStatus = document.getElementById("detailSaveStatus");
const detailPanel = document.querySelector(".detail-panel");
const detailTagRow = document.getElementById("detailTagRow");
const detailTagInput = document.getElementById("detailTagInput");
const detailTagSuggest = document.getElementById("detailTagSuggest");
const Tags = window.TickNoteTags || {};

wireLogout(logoutBtn);

const STATS_FOLD_KEY = "tn_stats_collapsed";
const RANGE_KEY = "tn_dash_range";
const STATS_MAX_MINUTES = TN_STATS_MAX_MINUTES;

const insightCards = document.getElementById("insightCards");
const rangeSwitch = document.getElementById("rangeSwitch");
const heatmap = document.getElementById("heatmap");
const dayFilterNote = document.getElementById("dayFilterNote");
const exportCsvBtn = document.getElementById("exportCsvBtn");
const exportJsonBtn = document.getElementById("exportJsonBtn");
const exportStatus = document.getElementById("exportStatus");

let lastMe = null;
let lastSummary = null;
let lastSessions = null;
let activeRange = "all";
/** @type {string | null} */
let selectedDay = null;
/** @type {string | null} */
let detailSessionId = null;
let detailAttachments = [];
/** @type {string[]} */
let detailTags = [];
/** @type {string[]} */
let catalogPathsCache = [];
let detailPersistTimer = null;
let detailPersisting = false;
let searchQuery = "";

function renderWebDetailTags() {
  if (!detailTagRow) return;
  detailTags = Tags.normalizeTagList
    ? Tags.normalizeTagList(detailTags)
    : detailTags;
  if (!detailTags.length) {
    detailTagRow.innerHTML = `<span class="muted">${escapeHtml(
      t("app.detail_tags_empty")
    )}</span>`;
    return;
  }
  detailTagRow.innerHTML = detailTags
    .map(
      (tag) =>
        `<span class="tag-chip"><span class="tag-chip-text">#${escapeHtml(
          tag
        )}</span><button type="button" class="tag-chip-x" data-remove-tag="${escapeHtml(
          tag
        )}">×</button></span>`
    )
    .join("");
}

function hideWebTagSuggest() {
  if (!detailTagSuggest) return;
  detailTagSuggest.classList.add("hidden");
  detailTagSuggest.innerHTML = "";
}

async function ensureCatalogPathsCache() {
  if (catalogPathsCache.length) return catalogPathsCache;
  try {
    const data = await api("/api/tags/catalog");
    catalogPathsCache = Array.isArray(data.paths) ? data.paths : [];
  } catch {
    catalogPathsCache = [];
  }
  return catalogPathsCache;
}

async function refreshWebTagSuggest() {
  const raw = String(detailTagInput?.value || "").trim().replace(/^#+/, "");
  if (!raw) {
    hideWebTagSuggest();
    return;
  }
  const paths = await ensureCatalogPathsCache();
  let items = Tags.suggestTags ? Tags.suggestTags(paths, raw, 8) : [];
  const typed = Tags.normalizeTagPath ? Tags.normalizeTagPath(raw) : raw;
  if (typed && !items.includes(typed)) items = [typed, ...items].slice(0, 8);
  if (!items.length) {
    hideWebTagSuggest();
    return;
  }
  detailTagSuggest.classList.remove("hidden");
  detailTagSuggest.innerHTML = items
    .map(
      (path) =>
        `<button type="button" class="tag-suggest-item" data-tag="${escapeHtml(
          path
        )}">#${escapeHtml(path)}</button>`
    )
    .join("");
}

function commitWebTagInput() {
  const raw = String(detailTagInput?.value || "").trim();
  if (!raw) return;
  const extracted = Tags.extractTagsFromNote
    ? Tags.extractTagsFromNote(raw.startsWith("#") ? raw : `#${raw}`, detailTags)
    : {
        tags: Tags.normalizeTagList
          ? Tags.normalizeTagList([...detailTags, raw.replace(/^#+/, "")])
          : [...detailTags, raw.replace(/^#+/, "")],
      };
  detailTags = extracted.tags;
  if (detailTagInput) detailTagInput.value = "";
  hideWebTagSuggest();
  renderWebDetailTags();
  schedulePersistDetail(200);
}

function toLocalInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function fromLocalInput(val) {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function applyStatsFold(collapsed) {
  if (!statsFold || !statsFoldToggle) return;
  statsFold.classList.toggle("is-collapsed", collapsed);
  statsFoldToggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
  try {
    localStorage.setItem(STATS_FOLD_KEY, collapsed ? "1" : "0");
  } catch {
    /* ignore */
  }
}

function initStatsFold() {
  let collapsed = false;
  try {
    collapsed = localStorage.getItem(STATS_FOLD_KEY) === "1";
  } catch {
    collapsed = false;
  }
  applyStatsFold(collapsed);
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function dayKey(date) {
  return tnDayKey(date);
}

function addDays(date, n) {
  return tnAddDays(date, n);
}

function mondayOf(date) {
  return tnMondayOf(date);
}

function sessionDate(session) {
  return tnSessionDate(session);
}

function readRange() {
  try {
    const saved = localStorage.getItem(RANGE_KEY);
    if (saved === "today" || saved === "7d" || saved === "30d" || saved === "all") {
      return saved;
    }
  } catch {
    /* ignore */
  }
  return "all";
}

function visibleSessions() {
  const all = lastSessions || [];
  if (selectedDay) {
    return all.filter((session) => {
      const when = sessionDate(session);
      return when && dayKey(when) === selectedDay;
    });
  }
  const startToday = new Date();
  startToday.setHours(0, 0, 0, 0);
  let from = null;
  if (activeRange === "today") from = startToday;
  else if (activeRange === "7d") from = addDays(startToday, -6);
  else if (activeRange === "30d") from = addDays(startToday, -29);
  if (!from) return all;
  return all.filter((session) => {
    const when = sessionDate(session);
    return when && when >= from;
  });
}

function searchedSessions(list) {
  const query = String(searchQuery || "").trim().toLowerCase();
  if (!query) return list;
  return list.filter((session) =>
    [session.note, session.details, session.device]
      .map((value) => String(value || "").toLowerCase())
      .some((text) => text.includes(query))
  );
}

function heatLevel(minutes) {
  return tnHeatLevel(minutes);
}

function streakDays(byDay) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let cursor = byDay.has(dayKey(today)) ? today : addDays(today, -1);
  let count = 0;
  while (byDay.has(dayKey(cursor))) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

function syncRangeUi() {
  rangeSwitch?.querySelectorAll("[data-range]").forEach((button) => {
    const on = !selectedDay && button.getAttribute("data-range") === activeRange;
    button.classList.toggle("is-active", on);
    button.setAttribute("aria-selected", on ? "true" : "false");
  });
}

function paintInsights() {
  if (!insightCards) return;
  const allSummary = summarizeSessions(lastSessions || [], {
    maxMinutes: STATS_MAX_MINUTES,
  });
  const rangeSummary = summarizeSessions(visibleSessions(), {
    maxMinutes: STATS_MAX_MINUTES,
  });
  const today = dayKey(new Date());
  const weekStart = dayKey(mondayOf(new Date()));
  let weekMinutes = 0;
  for (const [date, minutes] of allSummary.byDay) {
    if (date >= weekStart && date <= today) weekMinutes += minutes;
  }
  const cards = [
    [t("app.insight_range_total"), formatDuration(rangeSummary.totalMinutes)],
    [t("app.insight_today"), formatDuration(allSummary.byDay.get(today) || 0)],
    [t("app.insight_week"), formatDuration(weekMinutes)],
    [
      t("app.insight_streak"),
      t("app.insight_streak_value", { n: streakDays(allSummary.byDay) }),
    ],
  ];
  insightCards.innerHTML = cards
    .map(
      ([label, value]) =>
        `<article class="card insight-card"><div class="label">${escapeHtml(label)}</div><div class="value">${escapeHtml(value)}</div></article>`
    )
    .join("");
}

function paintHeatmap() {
  if (!heatmap) return;
  const byDay = summarizeSessions(lastSessions || []).byDay;
  const todayKey = dayKey(new Date());
  const start = addDays(mondayOf(new Date()), -19 * 7);
  const cells = [];
  for (let i = 0; i < 20 * 7; i += 1) {
    const date = addDays(start, i);
    const key = dayKey(date);
    const future = key > todayKey;
    const minutes = future ? 0 : byDay.get(key) || 0;
    const level = future ? 0 : heatLevel(minutes);
    const tip = future ? "" : t("app.heat_tip", { date: key, time: formatDuration(minutes) });
    cells.push(
      `<button type="button" class="heat-cell${selectedDay === key ? " is-selected" : ""}${future ? " is-future" : ""}" data-day="${key}" data-level="${level}" ${future ? "disabled" : ""} title="${escapeHtml(tip)}" aria-label="${escapeHtml(tip || key)}"></button>`
    );
  }
  heatmap.innerHTML = cells.join("");
  if (!dayFilterNote) return;
  if (!selectedDay) {
    dayFilterNote.classList.add("hidden");
    dayFilterNote.innerHTML = "";
    return;
  }
  dayFilterNote.classList.remove("hidden");
  dayFilterNote.innerHTML = `<span>${escapeHtml(t("app.day_filter", { date: selectedDay }))}</span> <button type="button" class="ghost" id="clearDayBtn">${escapeHtml(t("app.day_clear"))}</button>`;
  document.getElementById("clearDayBtn")?.addEventListener("click", () => {
    selectedDay = null;
    paintDashboard();
  });
}

function paintSessions() {
  renderSessions(sessionList, visibleSessions(), sessionCount, {
    editable: true,
    authed: true,
    query: searchQuery,
    limit: searchQuery ? 500 : 120,
  });
  hydrateAuthedImages(sessionList);
}

function paintDashboard() {
  const summary = summarizeSessions(visibleSessions(), {
    maxMinutes: STATS_MAX_MINUTES,
  });
  lastSummary = summary;
  if (summaryCards) renderSummaryCards(summaryCards, summary);
  paintInsights();
  paintHeatmap();
  syncRangeUi();
  paintSessions();
}

async function hydrateAuthedImages(root) {
  if (!root) return;
  const buttons = root.querySelectorAll("button.session-attach-image.authed");
  for (const btn of buttons) {
    const sha = btn.getAttribute("data-sha");
    const name = btn.getAttribute("data-name") || "";
    if (!sha) continue;
    try {
      const blob = await fetchAttachmentBlob(sha, name);
      const url = URL.createObjectURL(blob);
      btn.outerHTML = `<a class="session-attach-image" href="${url}" target="_blank" rel="noopener"><img src="${url}" alt="${escapeHtml(
        name
      )}" loading="lazy" /></a>`;
    } catch {
      // leave placeholder
    }
  }
}

async function loadDashboard() {
  const me = await requireAuthOrRedirect();
  if (!me) return;
  lastMe = me;
  paintUserChip(me);

  welcome.textContent = t("app.welcome", {
    name: me.displayName || me.username,
  });
  if (me.isPublic) {
    publicLink.href = me.publicUrl;
    publicLink.classList.remove("hidden");
  } else {
    publicLink.classList.add("hidden");
  }

  const sessionsPayload = await api("/api/sessions");
  lastSessions = sessionsPayload.sessions || [];
  activeRange = readRange();
  paintDashboard();

  const hash = String(location.hash || "");
  const sessionMatch = hash.match(/session=([^&]+)/i);
  if (sessionMatch) {
    const sid = decodeURIComponent(sessionMatch[1]);
    if (sid) openDetail(sid).catch(() => {});
  }
}

function rerenderCached() {
  if (window.TickNoteI18n) window.TickNoteI18n.applyI18n();
  if (lastMe) {
    paintUserChip(lastMe);
    welcome.textContent = t("app.welcome", {
      name: lastMe.displayName || lastMe.username,
    });
    if (lastMe.isPublic) {
      publicLink.href = lastMe.publicUrl;
      publicLink.classList.remove("hidden");
    } else {
      publicLink.classList.add("hidden");
    }
  }
  if (lastSummary && lastSessions) {
    paintDashboard();
  }
  if (detailSessionId && detailSaveStatus && !detailPersisting) {
    detailSaveStatus.textContent = "";
  }
}

function closeDetail() {
  detailSessionId = null;
  detailAttachments = [];
  detailOverlay?.classList.add("hidden");
  detailOverlay?.setAttribute("aria-hidden", "true");
  document.body.classList.remove("detail-open");
  if (detailSaveStatus) detailSaveStatus.textContent = "";
}

function paintUserChip(me) {
  if (typeof syncAuthChrome === "function") {
    syncAuthChrome({ me }).catch(() => {});
    return;
  }
  const chip = document.getElementById("userChip");
  if (chip && typeof fillUserChip === "function") fillUserChip(chip, me);
}

async function renderDetailAttachments() {
  if (!detailAttachList) return;
  if (!detailAttachments.length) {
    detailAttachList.innerHTML = `<div class="muted">${escapeHtml(
      t("app.detail_no_files")
    )}</div>`;
    return;
  }
  const parts = [];
  for (const att of detailAttachments) {
    let thumb = `<div class="detail-thumb">${escapeHtml(
      (att.name || "file").slice(0, 4)
    )}</div>`;
    if (isImageAttachment(att)) {
      try {
        const blob = await fetchAttachmentBlob(att.sha256, att.name);
        const url = URL.createObjectURL(blob);
        thumb = `<div class="detail-thumb"><img src="${url}" alt="" /></div>`;
      } catch {
        // placeholder
      }
    }
    parts.push(`
      <div class="detail-attach-item">
        ${thumb}
        <div>
          <div class="detail-attach-name">${escapeHtml(att.name || "file")}</div>
          <div class="muted">${escapeHtml(formatBytes(att.size))}</div>
        </div>
        <div class="detail-attach-actions">
          <button type="button" class="ghost" data-open-sha="${escapeHtml(
            att.sha256
          )}">${escapeHtml(t("app.detail_open_file"))}</button>
          <button type="button" class="ghost" data-remove-sha="${escapeHtml(
            att.sha256
          )}">${escapeHtml(t("app.detail_remove_file"))}</button>
        </div>
      </div>`);
  }
  detailAttachList.innerHTML = parts.join("");
}

async function openDetail(sessionId) {
  const session = (lastSessions || []).find((s) => s.id === sessionId);
  if (!session) return;
  detailSessionId = sessionId;
  detailAttachments = Array.isArray(session.attachments)
    ? [...session.attachments]
    : [];
  if (detailTitle) detailTitle.textContent = localizeNote(session.note);
  if (detailMeta) {
    detailMeta.textContent = `${formatClock(session.startedAt)} → ${formatClock(
      session.endedAt || session.startedAt
    )} · ${formatDuration(session.minutes)}`;
  }
  if (detailNoteInput) detailNoteInput.value = session.note || "";
  if (detailBodyInput) detailBodyInput.value = session.details || "";
  detailTags = Tags.normalizeTagList
    ? Tags.normalizeTagList(session.tags)
    : Array.isArray(session.tags)
      ? [...session.tags]
      : [];
  if (Tags.extractTagsFromNote && detailNoteInput) {
    const extracted = Tags.extractTagsFromNote(detailNoteInput.value, detailTags);
    detailTags = extracted.tags;
    detailNoteInput.value = extracted.note;
  }
  renderWebDetailTags();
  hideWebTagSuggest();
  ensureCatalogPathsCache().catch(() => {});
  if (detailStartedInput) detailStartedInput.value = toLocalInput(session.startedAt);
  if (detailEndedInput) {
    detailEndedInput.value = toLocalInput(session.endedAt || session.startedAt);
  }
  if (detailMinutesInput) detailMinutesInput.value = String(session.minutes ?? 0);
  if (detailDeviceInput) detailDeviceInput.value = session.device || "";
  if (detailPrivateInput) detailPrivateInput.checked = Boolean(session.isPrivate);
  if (detailSaveStatus) detailSaveStatus.textContent = "";
  detailOverlay?.classList.remove("hidden");
  detailOverlay?.setAttribute("aria-hidden", "false");
  document.body.classList.add("detail-open");
  await renderDetailAttachments();
  window.requestAnimationFrame(() => {
    detailNoteInput?.focus();
    detailNoteInput?.select?.();
  });
}

function buildDetailPayload(current) {
  const startedAt =
    fromLocalInput(detailStartedInput?.value) || current.startedAt;
  const endedAt =
    fromLocalInput(detailEndedInput?.value) ||
    current.endedAt ||
    startedAt;
  const minutesRaw = Number(detailMinutesInput?.value);
  const minutes = Number.isFinite(minutesRaw)
    ? Math.max(0, Math.round(minutesRaw))
    : current.minutes;
  let note = (detailNoteInput?.value || "").trim() || t("common.unnamed");
  if (Tags.extractTagsFromNote) {
    const extracted = Tags.extractTagsFromNote(note, detailTags);
    note = extracted.note || t("common.unnamed");
    detailTags = extracted.tags;
    if (detailNoteInput) {
      detailNoteInput.value = note === t("common.unnamed") ? "" : note;
    }
    renderWebDetailTags();
  }
  return {
    ...current,
    note,
    details: detailBodyInput?.value || "",
    device: (detailDeviceInput?.value || "").trim(),
    startedAt,
    endedAt,
    minutes,
    isPrivate: Boolean(detailPrivateInput?.checked),
    attachments: detailAttachments,
    tags: Tags.normalizeTagList ? Tags.normalizeTagList(detailTags) : detailTags,
    updatedAt: new Date().toISOString(),
  };
}

async function persistDetail() {
  if (!detailSessionId || detailPersisting) return;
  const current = (lastSessions || []).find((s) => s.id === detailSessionId);
  if (!current) return;
  detailPersisting = true;
  if (detailSaveStatus) detailSaveStatus.textContent = t("app.detail_saving");
  try {
    const next = buildDetailPayload(current);
    if (detailTitle) detailTitle.textContent = localizeNote(next.note);
    if (detailMeta) {
      detailMeta.textContent = `${formatClock(next.startedAt)} → ${formatClock(
        next.endedAt || next.startedAt
      )} · ${formatDuration(next.minutes)}`;
    }
    await api("/api/sync/push", {
      method: "POST",
      body: JSON.stringify({ sessions: [next] }),
    });
    lastSessions = (lastSessions || []).map((s) =>
      s.id === next.id ? next : s
    );
    paintSessions();
    if (detailSaveStatus) detailSaveStatus.textContent = t("app.detail_saved");
  } catch (err) {
    if (detailSaveStatus) {
      detailSaveStatus.textContent = err.message || String(err);
    }
    throw err;
  } finally {
    detailPersisting = false;
  }
}

/** Soft-delete tombstone — same shape desktop sync uses so peers drop the row. */
function buildDeleteTombstone(current) {
  const stamp = new Date().toISOString();
  return {
    id: current.id,
    note: current.note || "",
    details: "",
    attachments: [],
    tags: Array.isArray(current.tags) ? current.tags : [],
    rounds: 0,
    minutes: 0,
    device: current.device || "",
    startedAt: current.startedAt || null,
    endedAt: current.endedAt || null,
    updatedAt: stamp,
    deleted: true,
    isPrivate: Boolean(current.isPrivate),
  };
}

async function deleteDetailSession() {
  if (!detailSessionId || detailPersisting) return;
  const current = (lastSessions || []).find((s) => s.id === detailSessionId);
  if (!current) return;
  if (!window.confirm(t("app.detail_delete_confirm"))) return;

  if (detailPersistTimer) {
    clearTimeout(detailPersistTimer);
    detailPersistTimer = null;
  }

  detailPersisting = true;
  if (detailDeleteBtn) detailDeleteBtn.disabled = true;
  if (detailSaveBtn) detailSaveBtn.disabled = true;
  if (detailSaveStatus) detailSaveStatus.textContent = t("app.detail_deleting");
  try {
    const tombstone = buildDeleteTombstone(current);
    await api("/api/sync/push", {
      method: "POST",
      body: JSON.stringify({ sessions: [tombstone] }),
    });
    lastSessions = (lastSessions || []).filter((s) => s.id !== tombstone.id);
    paintSessions();
    if (detailSaveStatus) detailSaveStatus.textContent = t("app.detail_deleted");
    closeDetail();
  } catch (err) {
    if (detailSaveStatus) {
      detailSaveStatus.textContent = err.message || String(err);
    }
    alert(err.message || String(err));
  } finally {
    detailPersisting = false;
    if (detailDeleteBtn) detailDeleteBtn.disabled = false;
    if (detailSaveBtn) detailSaveBtn.disabled = false;
  }
}

function schedulePersistDetail(delayMs = 500) {
  if (!detailSessionId) return;
  if (detailPersistTimer) clearTimeout(detailPersistTimer);
  detailPersistTimer = setTimeout(() => {
    detailPersistTimer = null;
    persistDetail().catch((err) => console.warn(err));
  }, delayMs);
}

async function importWebFiles(fileList) {
  const files = [...(fileList || [])];
  let changed = false;
  for (const file of files) {
    try {
      if (file.size > 10 * 1024 * 1024) {
        throw new Error(t("api.attachment_too_large"));
      }
      const meta = await uploadAttachmentFile(file);
      if (!meta?.sha256) continue;
      if (detailAttachments.some((a) => a.sha256 === meta.sha256)) continue;
      detailAttachments.push(meta);
      changed = true;
    } catch (err) {
      alert(err.message || String(err));
    }
  }
  if (!changed) return;
  await renderDetailAttachments();
  await persistDetail();
}

initStatsFold();
statsFoldToggle?.addEventListener("click", () => {
  const collapsed = !statsFold?.classList.contains("is-collapsed");
  applyStatsFold(collapsed);
});

sessionSearch?.addEventListener("input", () => {
  searchQuery = sessionSearch.value || "";
  paintSessions();
});

refreshBtn.addEventListener("click", () => {
  loadDashboard().catch((err) => {
    welcome.textContent = err.message;
  });
});

sessionList?.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const fileBtn = target.closest("button.session-attach-file.authed");
  if (fileBtn instanceof HTMLElement && fileBtn.dataset.sha) {
    event.preventDefault();
    event.stopPropagation();
    fetchAttachmentBlob(fileBtn.dataset.sha, fileBtn.dataset.name || "")
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        window.open(url, "_blank", "noopener");
      })
      .catch((err) => alert(err.message || String(err)));
    return;
  }
  if (target.closest("a, button")) return;
  const row = target.closest("[data-session-id]");
  if (!(row instanceof HTMLElement) || !row.dataset.sessionId) return;
  openDetail(row.dataset.sessionId).catch(() => {});
});

function flushAndCloseDetail() {
  if (detailPersistTimer) {
    clearTimeout(detailPersistTimer);
    detailPersistTimer = null;
  }
  persistDetail()
    .catch((err) => alert(err.message || String(err)))
    .finally(() => closeDetail());
}

detailCloseBtn?.addEventListener("click", () => flushAndCloseDetail());
detailOverlay?.addEventListener("click", (event) => {
  if (event.target === detailOverlay) flushAndCloseDetail();
});
detailSaveBtn?.addEventListener("click", () => {
  if (detailPersistTimer) {
    clearTimeout(detailPersistTimer);
    detailPersistTimer = null;
  }
  persistDetail().catch((err) => alert(err.message || String(err)));
});

detailDeleteBtn?.addEventListener("click", () => {
  deleteDetailSession().catch((err) => alert(err.message || String(err)));
});

[
  detailNoteInput,
  detailBodyInput,
  detailStartedInput,
  detailEndedInput,
  detailMinutesInput,
  detailDeviceInput,
].forEach((el) => {
  el?.addEventListener("input", () => schedulePersistDetail());
  el?.addEventListener("change", () => schedulePersistDetail());
});
detailPrivateInput?.addEventListener("change", () => schedulePersistDetail(200));

detailFileInput?.addEventListener("change", async () => {
  const files = [...(detailFileInput.files || [])];
  detailFileInput.value = "";
  await importWebFiles(files);
});
detailAttachList?.addEventListener("click", async (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const openBtn = target.closest("[data-open-sha]");
  if (openBtn instanceof HTMLElement && openBtn.dataset.openSha) {
    const att = detailAttachments.find((a) => a.sha256 === openBtn.dataset.openSha);
    try {
      const blob = await fetchAttachmentBlob(openBtn.dataset.openSha, att?.name);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener");
    } catch (err) {
      alert(err.message || String(err));
    }
    return;
  }
  const removeBtn = target.closest("[data-remove-sha]");
  if (removeBtn instanceof HTMLElement && removeBtn.dataset.removeSha) {
    detailAttachments = detailAttachments.filter(
      (a) => a.sha256 !== removeBtn.dataset.removeSha
    );
    await renderDetailAttachments();
    await persistDetail();
  }
});

async function handleWebClipboard(event) {
  if (!detailSessionId) return;
  const clipboard = event.clipboardData;
  if (!clipboard) return;
  const files = [];
  if (clipboard.files?.length) files.push(...clipboard.files);
  else if (clipboard.items?.length) {
    for (const item of clipboard.items) {
      if (item.kind === "file") {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
  }
  if (!files.length) return;
  event.preventDefault();
  await importWebFiles(files);
}

detailPanel?.addEventListener("paste", (event) => {
  handleWebClipboard(event).catch(() => {});
});
["dragenter", "dragover"].forEach((type) => {
  detailPanel?.addEventListener(type, (event) => {
    event.preventDefault();
    detailPanel.classList.add("drag-over");
  });
});
detailPanel?.addEventListener("dragleave", (event) => {
  if (event.target === detailPanel) detailPanel.classList.remove("drag-over");
});
detailPanel?.addEventListener("drop", (event) => {
  event.preventDefault();
  detailPanel.classList.remove("drag-over");
  if (event.dataTransfer?.files?.length) {
    importWebFiles(event.dataTransfer.files).catch(() => {});
  }
});

function downloadText(filename, text, mime) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function csvCell(value) {
  let text = String(value ?? "");
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function exportRows() {
  return searchedSessions(visibleSessions());
}

function noteExport(rows) {
  if (!exportStatus) return;
  exportStatus.textContent = rows.length
    ? t("app.export_done", { n: rows.length })
    : t("app.export_empty");
}

function exportCsv() {
  const rows = exportRows();
  noteExport(rows);
  if (!rows.length) return;
  const header = ["started_at", "ended_at", "minutes", "note", "details", "device", "private"];
  const lines = [header.join(",")];
  for (const session of rows) {
    lines.push(
      [
        session.startedAt || "",
        session.endedAt || "",
        session.minutes ?? "",
        session.note || "",
        session.details || "",
        session.device || "",
        session.isPrivate ? "1" : "0",
      ]
        .map(csvCell)
        .join(",")
    );
  }
  const stamp = dayKey(new Date());
  downloadText(`ticknote-${stamp}.csv`, `\uFEFF${lines.join("\n")}`, "text/csv;charset=utf-8");
}

function exportJson() {
  const rows = exportRows();
  noteExport(rows);
  if (!rows.length) return;
  const stamp = dayKey(new Date());
  downloadText(
    `ticknote-${stamp}.json`,
    JSON.stringify(rows, null, 2),
    "application/json"
  );
}

rangeSwitch?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-range]");
  if (!button) return;
  activeRange = button.getAttribute("data-range") || "all";
  selectedDay = null;
  try {
    localStorage.setItem(RANGE_KEY, activeRange);
  } catch {
    /* ignore */
  }
  if (exportStatus) exportStatus.textContent = "";
  paintDashboard();
});

heatmap?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-day]");
  if (!button || button.disabled) return;
  const day = button.getAttribute("data-day");
  selectedDay = selectedDay === day ? null : day;
  if (exportStatus) exportStatus.textContent = "";
  paintDashboard();
});

exportCsvBtn?.addEventListener("click", exportCsv);
exportJsonBtn?.addEventListener("click", exportJson);

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && detailSessionId) flushAndCloseDetail();
  if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
  const tag = document.activeElement?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || document.activeElement?.isContentEditable) {
    return;
  }
  if (detailSessionId) return;
  event.preventDefault();
  sessionSearch?.focus();
});

window.addEventListener("ticknote:localechange", rerenderCached);

detailTagRow?.addEventListener("click", (event) => {
  const btn = event.target.closest?.("[data-remove-tag]");
  if (!btn) return;
  const tag = btn.getAttribute("data-remove-tag");
  detailTags = detailTags.filter((t) => t !== tag);
  renderWebDetailTags();
  schedulePersistDetail(200);
});

detailTagInput?.addEventListener("input", () => {
  refreshWebTagSuggest().catch(() => {});
});

detailTagInput?.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === "," || event.key === " ") {
    if (String(detailTagInput.value || "").trim()) {
      event.preventDefault();
      commitWebTagInput();
    }
  } else if (event.key === "Escape") {
    hideWebTagSuggest();
  }
});

detailTagSuggest?.addEventListener("click", (event) => {
  const btn = event.target.closest?.("[data-tag]");
  if (!btn) return;
  if (detailTagInput) detailTagInput.value = btn.getAttribute("data-tag") || "";
  commitWebTagInput();
});

loadDashboard().catch((err) => {
  welcome.textContent = err.message;
});
