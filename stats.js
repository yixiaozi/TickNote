const { t, applyI18n, formatDuration, setLocale } = window.TickNoteI18n;

const recordListEl = document.getElementById("recordList");
const hourListEl = document.getElementById("hourList");
const emptyEl = document.getElementById("empty");
const hourEmptyEl = document.getElementById("hourEmpty");
const totalMinutesEl = document.getElementById("totalMinutes");
const totalSessionsEl = document.getElementById("totalSessions");
const dateLabel = document.getElementById("dateLabel");
const homeBtn = document.getElementById("homeBtn");
const allDayBtn = document.getElementById("allDayBtn");
const prevDayBtn = document.getElementById("prevDayBtn");
const nextDayBtn = document.getElementById("nextDayBtn");
const closeBtn = document.getElementById("closeBtn");
const miniBtn = document.getElementById("miniBtn");
const searchBtn = document.getElementById("searchBtn");
const deviceBtn = document.getElementById("deviceBtn");
const lockBtn = document.getElementById("lockBtn");
const topBtn = document.getElementById("topBtn");
const opacityBtn = document.getElementById("opacityBtn");
const miniEmptyEl = document.getElementById("miniEmpty");
const calendarPop = document.getElementById("calendarPop");
const calDays = document.getElementById("calDays");
const calMonthLabel = document.getElementById("calMonthLabel");
const calPrevMonth = document.getElementById("calPrevMonth");
const calNextMonth = document.getElementById("calNextMonth");
const navLineEl = document.getElementById("navLine");
const searchLineEl = document.getElementById("searchLine");
const searchInput = document.getElementById("searchInput");
const searchClearBtn = document.getElementById("searchClearBtn");
const detailOverlay = document.getElementById("detailOverlay");
const detailTitle = document.getElementById("detailTitle");
const detailMeta = document.getElementById("detailMeta");
const detailNoteInput = document.getElementById("detailNoteInput");
const detailBodyInput = document.getElementById("detailBodyInput");
const detailAttachList = document.getElementById("detailAttachList");
const detailCloseBtn = document.getElementById("detailCloseBtn");
const detailAddAttachBtn = document.getElementById("detailAddAttachBtn");
const detailPanel = document.getElementById("detailPanel");
const detailTagRow = document.getElementById("detailTagRow");
const detailTagInput = document.getElementById("detailTagInput");
const detailTagSuggest = document.getElementById("detailTagSuggest");
const openTagsManagerBtn = document.getElementById("openTagsManagerBtn");
const tagsManagerOverlay = document.getElementById("tagsManagerOverlay");
const tagsManagerCloseBtn = document.getElementById("tagsManagerCloseBtn");
const tagsManagerList = document.getElementById("tagsManagerList");
const tagsManagerNewName = document.getElementById("tagsManagerNewName");
const tagsManagerAddBtn = document.getElementById("tagsManagerAddBtn");
const Tags = window.TickNoteTags || {};

let sessionsCache = [];
/** @type {string[]} */
let detailTags = [];
/** @type {object[]} */
let tagsCatalogCache = [];
let selectedDate = toDateKey(new Date());
/** @type {number | null} */
let selectedHour = null;
let calendarMonth = startOfMonth(new Date());
let calendarOpen = false;
let searchOpen = false;
let searchQuery = "";
/** @type {string | null} */
let detailSessionId = null;
/** @type {Array<{id:string,name:string,mime:string,size:number,sha256:string,createdAt:string}>} */
let detailAttachments = [];
let detailPersistTimer = null;
let detailPersisting = false;
let prefs = {
  alwaysOnTop: false,
  locked: false,
  opacity: 1,
  mini: false,
  showDevice: false,
};

const OPACITY_STEPS = [1, 0.85, 0.7, 0.55];
const MINI_LIMIT = 5;
const GAP_THRESHOLD_MS = 5000;
/** @type {Set<string>} */
let dismissedGaps = new Set();
/** @type {{ dateKey: string, sessionsRef: any, items: any[] } | null} */
let dayTimelineCache = null;

function gapPlaceholder() {
  return t("stats.gap_placeholder");
}

function isGapPlaceholderText(text) {
  const v = String(text || "").trim();
  if (!v) return false;
  const dicts = window.TickNoteI18n.dictionaries || {};
  return (
    v === gapPlaceholder() ||
    v === t("stats.gap_note") ||
    v === dicts.en?.["stats.gap_placeholder"] ||
    v === dicts.zh?.["stats.gap_placeholder"] ||
    v === dicts.en?.["stats.gap_note"] ||
    v === dicts.zh?.["stats.gap_note"]
  );
}

function applyLocale(locale) {
  setLocale(locale || "en");
  applyI18n();
  document.title = t("stats.title");
  dayTimelineCache = null;
  renderPrefs();
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** Plain-text caret offset inside a contenteditable root. */
function getCaretTextOffset(root) {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !root.contains(sel.anchorNode)) return null;
  const range = sel.getRangeAt(0).cloneRange();
  range.selectNodeContents(root);
  range.setEnd(sel.anchorNode, sel.anchorOffset);
  return range.toString().length;
}

function setCaretTextOffset(root, offset) {
  if (!(root instanceof HTMLElement) || offset == null) return;
  const target = Math.max(0, Number(offset) || 0);
  const sel = window.getSelection();
  if (!sel) return;

  let remaining = target;
  const place = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const len = node.textContent?.length || 0;
      if (remaining <= len) {
        const range = document.createRange();
        range.setStart(node, remaining);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
        return true;
      }
      remaining -= len;
      return false;
    }
    for (const child of node.childNodes) {
      if (place(child)) return true;
    }
    return false;
  };

  if (!place(root)) {
    const range = document.createRange();
    range.selectNodeContents(root);
    range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
  }
}

function pad(n) {
  return String(n).padStart(2, "0");
}

function toDateKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}`;
}

function parseDateKey(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function sessionTime(session) {
  const raw = session.endedAt || session.startedAt;
  const d = raw ? new Date(raw) : new Date(0);
  return Number.isNaN(d.getTime()) ? new Date(0) : d;
}

function formatClock(date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Prefer wall-clock range; fall back to stored minutes. */
function sessionMinutes(session) {
  const start = session.startedAt ? new Date(session.startedAt).getTime() : NaN;
  const end = session.endedAt
    ? new Date(session.endedAt).getTime()
    : sessionTime(session).getTime();
  if (!Number.isNaN(start) && !Number.isNaN(end) && end > start) {
    return Math.round(((end - start) / 60_000) * 10) / 10;
  }
  return Math.max(0, Number(session.minutes) || 0);
}

function formatDateShort(key) {
  const date = parseDateKey(key);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}`;
}

function availableDates() {
  return [
    ...new Set(sessionsCache.map((s) => toDateKey(sessionTime(s)))),
  ].sort();
}

function sessionsOnDate(dateKey) {
  return sessionsCache.filter((s) => toDateKey(sessionTime(s)) === dateKey);
}

function hoursForDate(dateKey) {
  const hours = new Set();
  for (const item of getDayTimeline(dateKey)) {
    hours.add(hourOfEnd(sessionEnd(item)));
  }
  return [...hours].sort((a, b) => a - b);
}

function sessionStart(session) {
  const raw = session.startedAt || session.endedAt;
  const d = raw ? new Date(raw) : new Date(0);
  return Number.isNaN(d.getTime()) ? new Date(0) : d;
}

function sessionEnd(session) {
  return sessionTime(session);
}

function gapId(startIso, endIso) {
  return `gap:${startIso}|${endIso}`;
}

function splitRangeByHour(start, end) {
  const parts = [];
  let cursor = new Date(start.getTime());
  const endMs = end.getTime();
  while (cursor.getTime() < endMs) {
    const nextHour = new Date(cursor);
    nextHour.setMinutes(0, 0, 0);
    nextHour.setHours(nextHour.getHours() + 1);
    const sliceEndMs = Math.min(nextHour.getTime(), endMs);
    if (sliceEndMs - cursor.getTime() > GAP_THRESHOLD_MS) {
      parts.push({
        start: new Date(cursor.getTime()),
        end: new Date(sliceEndMs),
      });
    }
    cursor = new Date(sliceEndMs);
  }
  return parts;
}

function buildGapItems(gapStart, gapEnd) {
  return splitRangeByHour(gapStart, gapEnd)
    .map(({ start, end }) => {
      const startedAt = start.toISOString();
      const endedAt = end.toISOString();
      const id = gapId(startedAt, endedAt);
      if (dismissedGaps.has(id)) return null;
      const minutes = Math.round(((end - start) / 60_000) * 10) / 10;
      return {
        id,
        isGap: true,
        note: gapPlaceholder(),
        rounds: 0,
        minutes,
        startedAt,
        endedAt,
        device: "",
      };
    })
    .filter(Boolean);
}

function insertGaps(sessions) {
  const sorted = [...sessions].sort(
    (a, b) => sessionStart(a).getTime() - sessionStart(b).getTime()
  );
  const withGaps = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const current = sorted[i];
    if (i > 0) {
      const prev = sorted[i - 1];
      const gapStart = sessionEnd(prev);
      const gapEnd = sessionStart(current);
      if (gapEnd.getTime() - gapStart.getTime() > GAP_THRESHOLD_MS) {
        withGaps.push(...buildGapItems(gapStart, gapEnd));
      }
    }
    withGaps.push(current);
  }
  return withGaps.sort(
    (a, b) => sessionEnd(b).getTime() - sessionEnd(a).getTime()
  );
}

function getDayTimeline(dateKey) {
  if (
    dayTimelineCache &&
    dayTimelineCache.dateKey === dateKey &&
    dayTimelineCache.sessionsRef === sessionsCache
  ) {
    return dayTimelineCache.items;
  }
  const items = insertGaps(sessionsOnDate(dateKey));
  dayTimelineCache = {
    dateKey,
    sessionsRef: sessionsCache,
    items,
  };
  return items;
}

/** Bucket by end time; exact :00:00 counts as previous hour (e.g. 14:00 → 13). */
function hourOfEnd(date) {
  const h = date.getHours();
  const atHourMark =
    date.getMinutes() === 0 &&
    date.getSeconds() === 0 &&
    date.getMilliseconds() === 0;
  if (atHourMark) {
    return h === 0 ? 0 : h - 1;
  }
  return h;
}

function recordsForSelection() {
  if (selectedHour === null) return [];
  const items = getDayTimeline(selectedDate);
  if (selectedHour === "all") return items;
  return items.filter((item) => hourOfEnd(sessionEnd(item)) === selectedHour);
}

function dayProgressRatio(dateKey) {
  const todayKey = toDateKey(new Date());
  if (dateKey !== todayKey) return null;
  const now = new Date();
  return Math.min(1, Math.max(0, (now.getHours() * 60 + now.getMinutes()) / (24 * 60)));
}

function hourProgressRatio(dateKey, hour) {
  const todayKey = toDateKey(new Date());
  if (dateKey !== todayKey) return null;
  const now = new Date();
  const currentHour = now.getHours();
  if (hour < currentHour) return 1;
  if (hour > currentHour) return 0;
  return Math.min(1, Math.max(0, (now.getMinutes() * 60 + now.getSeconds()) / 3600));
}

function updateSummary(items) {
  const realItems = items.filter((s) => !s.isGap);
  const totalMinutes = realItems.reduce(
    (sum, s) => sum + sessionMinutes(s),
    0
  );
  totalMinutesEl.textContent = formatDuration(totalMinutes);
  totalSessionsEl.textContent = String(realItems.length);
}

function neighborDate(current, direction) {
  const dates = availableDates();
  if (!dates.length) return null;
  const index = dates.indexOf(current);
  if (index < 0) {
    return direction < 0 ? dates[dates.length - 1] : dates[0];
  }
  const next = index + direction;
  if (next < 0 || next >= dates.length) return null;
  return dates[next];
}

function updateNavButtons() {
  prevDayBtn.disabled = !neighborDate(selectedDate, -1);
  nextDayBtn.disabled = !neighborDate(selectedDate, 1);
}

function renderDate() {
  dateLabel.textContent = formatDateShort(selectedDate);
  updateNavButtons();
}

function renderHours() {
  const hours = hoursForDate(selectedDate);
  allDayBtn?.classList.toggle("active", selectedHour === "all");
  allDayBtn?.classList.toggle("hidden", !hours.length);
  if (!hours.length) {
    selectedHour = null;
    hourListEl.innerHTML = "";
    return;
  }

  if (
    selectedHour !== "all" &&
    (selectedHour === null || !hours.includes(selectedHour))
  ) {
    selectedHour = hours[hours.length - 1];
  }
  allDayBtn?.classList.toggle("active", selectedHour === "all");

  hourListEl.innerHTML = hours
    .map((hour) => {
      const progress = hourProgressRatio(selectedDate, hour);
      const progressStyle =
        progress === null ? "" : ` style="--progress:${progress.toFixed(4)}"`;
      return `
      <button
        class="hour-chip${hour === selectedHour ? " active" : ""}"
        data-hour="${hour}"
        type="button"${progressStyle}
      ><span>${hour}</span></button>`;
    })
    .join("");
}

function latestSessions(limit) {
  return [...sessionsCache]
    .sort((a, b) => sessionTime(b).getTime() - sessionTime(a).getTime())
    .slice(0, limit);
}

function parseSearchQuery(query) {
  const tokens = String(query || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const include = [];
  const exclude = [];
  for (const token of tokens) {
    if (token.startsWith("-") && token.length > 1) {
      exclude.push(token.slice(1).toLowerCase());
    } else if (!token.startsWith("-")) {
      include.push(token.toLowerCase());
    }
  }
  return { include, exclude };
}

function sessionSearchHaystack(session) {
  return [
    String(session.note || ""),
    String(session.details || ""),
    String(session.device || ""),
    ...(Array.isArray(session.tags) ? session.tags : []),
    toDateKey(sessionTime(session)),
  ]
    .join("\n")
    .toLowerCase();
}

function sessionHasBlog(session) {
  if (!session || session.isGap) return false;
  if (String(session.details || "").trim()) return true;
  if (Array.isArray(session.tags) && session.tags.length) return true;
  return Array.isArray(session.attachments) && session.attachments.length > 0;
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

function highlightSearchHtml(text, includeTerms) {
  const raw = String(text || "");
  if (!includeTerms.length) return escapeHtml(raw);
  const lower = raw.toLowerCase();
  const terms = [...includeTerms]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const hits = [];
  for (const term of terms) {
    let from = 0;
    while (from < lower.length) {
      const i = lower.indexOf(term, from);
      if (i < 0) break;
      hits.push([i, i + term.length]);
      from = i + term.length;
    }
  }
  if (!hits.length) return escapeHtml(raw);
  hits.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const merged = [];
  for (const hit of hits) {
    const last = merged[merged.length - 1];
    if (last && hit[0] < last[1]) {
      last[1] = Math.max(last[1], hit[1]);
    } else {
      merged.push([hit[0], hit[1]]);
    }
  }
  let out = "";
  let cursor = 0;
  for (const [start, end] of merged) {
    if (cursor < start) out += escapeHtml(raw.slice(cursor, start));
    out += `<mark class="search-hit">${escapeHtml(raw.slice(start, end))}</mark>`;
    cursor = end;
  }
  if (cursor < raw.length) out += escapeHtml(raw.slice(cursor));
  return out;
}

function renderRecordItems(items, highlightTerms = []) {
  recordListEl.innerHTML = items
    .map((session) => {
      const time = sessionTime(session);
      const start = session.startedAt
        ? formatClock(new Date(session.startedAt))
        : t("common.dash");
      const end = formatClock(time);
      const minutes = sessionMinutes(session);
      const device = String(session.device || "").trim();
      const devicePart =
        prefs.showDevice && device
          ? `<div class="record-device" title="${escapeHtml(device)}">${highlightSearchHtml(device, highlightTerms)}</div>`
          : "";
      const isGap = Boolean(session.isGap);
      const noteText = isGap
        ? session.note || gapPlaceholder()
        : session.note || t("common.unnamed");
      const noteHtml = highlightTerms.length
        ? highlightSearchHtml(noteText, highlightTerms)
        : escapeHtml(noteText);
      const datePart = session.showDate
        ? `<div class="record-date">${escapeHtml(toDateKey(sessionEnd(session)))}</div>`
        : "";
      const gapSave = t("stats.gap_save");
      const gapDismiss = t("stats.gap_dismiss");
      const hasBlog = sessionHasBlog(session);
      const isPrivate = Boolean(session.isPrivate);
      const detailsText = String(session.details || "").trim();
      // Empty “add details” row is injected only while the title is focused.
      const detailsHtml =
        !isGap && detailsText
          ? `<div class="record-details" data-open-detail="${escapeHtml(
              session.id
            )}" title="${escapeHtml(t("stats.detail_open"))}">${
              highlightTerms.length
                ? highlightSearchHtml(detailsText, highlightTerms)
                : escapeHtml(detailsText)
            }</div>`
          : "";
      const privateBadge = !isGap && isPrivate
        ? `<span class="record-private" title="${escapeHtml(
            t("stats.private_badge")
          )}" aria-label="${escapeHtml(t("stats.private_badge"))}">🔒</span>`
        : "";
      const tags = !isGap && Array.isArray(session.tags) ? session.tags : [];
      const tagsHtml =
        !isGap && tags.length
          ? `<div class="record-tags">${tags
              .map(
                (tag) =>
                  `<span class="record-tag">#${
                    highlightTerms.length
                      ? highlightSearchHtml(String(tag), highlightTerms)
                      : escapeHtml(String(tag))
                  }</span>`
              )
              .join("")}</div>`
          : "";
      const attachments = (() => {
        const list = Array.isArray(session.attachments)
          ? session.attachments
          : [];
        const seen = new Set();
        return list.filter((att) => {
          const sha = String(att?.sha256 || "").toLowerCase();
          if (!sha || seen.has(sha)) return false;
          seen.add(sha);
          return true;
        });
      })();
      const thumbsHtml =
        !isGap && attachments.length
          ? `<div class="record-thumbs">${attachments
              .map((att) => {
                const label = escapeHtml(att.name || "file");
                if (isImageAttachment(att)) {
                  return `<button type="button" class="record-thumb image" data-open-attach="${escapeHtml(
                    att.sha256
                  )}" data-attach-name="${label}" title="${label}" aria-label="${label}">
                      <span class="record-thumb-ph" data-thumb-sha="${escapeHtml(
                        att.sha256
                      )}">${label.slice(0, 1)}</span>
                    </button>`;
                }
                return `<button type="button" class="record-thumb file" data-open-attach="${escapeHtml(
                  att.sha256
                )}" data-attach-name="${label}" title="${label}" aria-label="${label}">
                    <span>${label.slice(0, 8)}</span>
                  </button>`;
              })
              .join("")}</div>`
          : "";
      const actions = isGap
        ? `<div class="record-actions">
            <button class="gap-icon-btn save" type="button" data-fill-gap="${escapeHtml(session.id)}" title="${escapeHtml(gapSave)}" aria-label="${escapeHtml(gapSave)}">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 16.6 4.8 12.2l1.4-1.4 3 3 8-8 1.4 1.4-9.4 9.4z"/></svg>
            </button>
            <button class="gap-icon-btn danger" type="button" data-dismiss-gap="${escapeHtml(session.id)}" title="${escapeHtml(gapDismiss)}" aria-label="${escapeHtml(gapDismiss)}">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l1 2h4v2H4V6h4l1-2zm1 6h2v8h-2v-8zm4 0h2v8h-2v-8zM7 10h2v8H7v-8zm-1 12h12l1-12H5l1 12z"/></svg>
            </button>
          </div>`
        : "";
      return `
        <article class="record${isGap ? " gap" : ""}${hasBlog ? " has-blog" : ""}${isPrivate ? " is-private" : ""}" data-id="${escapeHtml(session.id)}" data-gap="${isGap ? "1" : "0"}">
          <div class="record-time">
            ${datePart}
            <div class="record-range">${start}→${end}</div>
            ${devicePart}
          </div>
          <div class="record-stats">${formatDuration(minutes)}${privateBadge}</div>
          <div class="record-main">
            <div class="record-copy">
              <div
                class="record-note"
                contenteditable="true"
                spellcheck="false"
                data-id="${escapeHtml(session.id)}"
                data-gap="${isGap ? "1" : "0"}"
                data-started="${escapeHtml(session.startedAt || "")}"
                data-ended="${escapeHtml(session.endedAt || "")}"
                data-minutes="${minutes}"
                data-placeholder="${isGap ? "1" : "0"}"
                title="${escapeHtml(t("stats.note_edit_title"))}"
              >${noteHtml}</div>
              ${tagsHtml}
              ${detailsHtml}
              ${thumbsHtml}
            </div>
            ${actions}
          </div>
        </article>`;
    })
    .join("");
  hydrateRecordThumbs();
}

async function hydrateRecordThumbs() {
  if (!recordListEl || !window.statsApi?.readAttachmentPreview) return;
  const nodes = recordListEl.querySelectorAll("[data-thumb-sha]");
  for (const node of nodes) {
    if (!(node instanceof HTMLElement)) continue;
    const sha = node.dataset.thumbSha;
    if (!sha) continue;
    try {
      const dataUrl = await window.statsApi.readAttachmentPreview(sha);
      if (!dataUrl) continue;
      const attName =
        node.closest("[data-attach-name]")?.getAttribute("data-attach-name") ||
        "";
      const mime = /\.png$/i.test(attName)
        ? "image/png"
        : /\.jpe?g$/i.test(attName)
          ? "image/jpeg"
          : /\.gif$/i.test(attName)
            ? "image/gif"
            : /\.webp$/i.test(attName)
              ? "image/webp"
              : "image/png";
      const src = dataUrl.replace(
        /^data:application\/octet-stream/,
        `data:${mime}`
      );
      node.outerHTML = `<img src="${src}" alt="" />`;
    } catch {
      // keep placeholder
    }
  }
}

function searchSessions(query) {
  const { include, exclude } = parseSearchQuery(query);
  if (!include.length && !exclude.length) return [];
  return [...sessionsCache]
    .filter((s) => {
      const hay = sessionSearchHaystack(s);
      if (exclude.some((k) => hay.includes(k))) return false;
      if (!include.length) return true;
      // Multiple terms = AND (must contain all)
      return include.every((k) => hay.includes(k));
    })
    .sort((a, b) => sessionTime(b).getTime() - sessionTime(a).getTime())
    .slice(0, 200)
    .map((s) => ({ ...s, showDate: true }));
}

function setSearchOpen(open) {
  searchOpen = Boolean(open);
  searchLineEl?.classList.toggle("hidden", !searchOpen);
  navLineEl?.classList.toggle("hidden", searchOpen || Boolean(prefs.mini));
  searchBtn?.classList.toggle("active", searchOpen);
  document.body.classList.toggle("searching", searchOpen);
  if (searchOpen) {
    setCalendarOpen(false);
    searchInput?.focus();
    searchInput?.select?.();
  } else {
    searchQuery = "";
    if (searchInput) searchInput.value = "";
  }
  renderRecords();
}

function jumpToNow() {
  setSearchOpen(false);
  selectedDate = toDateKey(new Date());
  selectedHour = new Date().getHours();
  dayTimelineCache = null;
  const hours = hoursForDate(selectedDate);
  if (hours.length && !hours.includes(selectedHour)) {
    selectedHour = hours[hours.length - 1];
  }
  if (!hours.length) selectedHour = null;
  render();
}

function renderRecords() {
  if (searchOpen) {
    emptyEl.classList.add("hidden");
    hourEmptyEl.classList.add("hidden");
    miniEmptyEl.classList.add("hidden");
    const items = searchSessions(searchQuery);
    emptyEl.classList.toggle("hidden", items.length > 0 || !searchQuery);
    if (!searchQuery) {
      emptyEl.textContent = t("stats.empty_search_hint");
      emptyEl.classList.remove("hidden");
    } else if (!items.length) {
      emptyEl.textContent = t("stats.empty_search");
      emptyEl.classList.remove("hidden");
    } else {
      emptyEl.textContent = t("stats.empty_day");
    }
    const { include } = parseSearchQuery(searchQuery);
    updateSummary(items);
    renderRecordItems(items, include);
    return;
  }

  if (prefs.mini) {
    const items = latestSessions(MINI_LIMIT);
    emptyEl.classList.add("hidden");
    hourEmptyEl.classList.add("hidden");
    miniEmptyEl.classList.toggle("hidden", items.length > 0);
    updateSummary(items);
    renderRecordItems(items);
    return;
  }

  miniEmptyEl.classList.add("hidden");
  emptyEl.textContent = t("stats.empty_day");
  const dayItems = sessionsOnDate(selectedDate);
  const items = recordsForSelection();

  emptyEl.classList.toggle("hidden", dayItems.length > 0);
  hourEmptyEl.classList.toggle(
    "hidden",
    !(dayItems.length > 0 && items.length === 0)
  );

  updateSummary(
    selectedHour === null || selectedHour === "all" ? dayItems : items
  );
  renderRecordItems(items);
}

function renderCalendar() {
  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();
  calMonthLabel.textContent = t("stats.month_label", {
    y: year,
    m: month + 1,
  });

  const firstDay = new Date(year, month, 1);
  const startWeekday = firstDay.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const enabled = new Set(availableDates());

  const cells = [];
  for (let i = 0; i < startWeekday; i += 1) {
    cells.push(`<button class="cal-day muted" type="button" disabled></button>`);
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const key = `${year}-${pad(month + 1)}-${pad(day)}`;
    const hasData = enabled.has(key);
    const selected = key === selectedDate;
    const progress = dayProgressRatio(key);
    const progressStyle =
      progress === null ? "" : ` style="--progress:${progress.toFixed(4)}"`;
    const todayClass = progress === null ? "" : " today";
    cells.push(`
      <button
        class="cal-day${hasData ? " enabled" : ""}${selected ? " selected" : ""}${todayClass}"
        type="button"
        data-date="${key}"
        ${hasData ? "" : "disabled"}${progressStyle}
      ><span>${day}</span></button>`);
  }

  calDays.innerHTML = cells.join("");
}

function setCalendarOpen(open) {
  calendarOpen = open;
  calendarPop.classList.toggle("hidden", !open);
  if (open) {
    calendarMonth = startOfMonth(parseDateKey(selectedDate));
    renderCalendar();
  }
}

function render() {
  renderDate();
  renderHours();
  renderRecords();
  if (calendarOpen) renderCalendar();
}

function setSessions(sessions) {
  sessionsCache = Array.isArray(sessions) ? sessions : [];
  dayTimelineCache = null;

  const dates = availableDates();
  if (dates.length && !dates.includes(selectedDate)) {
    selectedDate = dates[dates.length - 1];
  }

  const active = document.activeElement;
  const editingNote =
    active instanceof HTMLElement && active.classList.contains("record-note")
      ? active
      : null;

  // While typing, skip DOM rebuild — it would jump the caret to the start.
  if (editingNote) return;

  const listTop = recordListEl?.scrollTop || 0;
  render();
  if (recordListEl) recordListEl.scrollTop = listTop;
}

function cleanNoteForSave(note) {
  let n = String(note || "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\r\n/g, "\n")
    .trim();
  n = n.replace(/[\s\u3000]+/g, " ").trim();
  // Typing after the default title often yields「未命名xxx」— keep xxx only.
  n = n.replace(/^(未命名|Untitled)\s*/i, "").trim();
  return n || t("common.unnamed");
}

async function saveNote(sessionId, note) {
  const cleaned = cleanNoteForSave(note);
  const sessions = await window.statsApi.update({
    id: sessionId,
    note: cleaned,
  });
  if (!Array.isArray(sessions)) return;
  // Rebuild list so duration|pipe splits appear as separate records.
  setSessions(sessions);
}

function closeDetailPanel() {
  detailSessionId = null;
  detailAttachments = [];
  detailOverlay?.classList.add("hidden");
  detailOverlay?.setAttribute("aria-hidden", "true");
}

async function renderDetailAttachments() {
  if (!detailAttachList) return;
  if (!detailAttachments.length) {
    detailAttachList.innerHTML = `<div class="muted" style="font-size:12px">${escapeHtml(
      t("stats.detail_no_files")
    )}</div>`;
    return;
  }

  const parts = [];
  for (const att of detailAttachments) {
    let thumb = `<div class="detail-attach-thumb">${escapeHtml(
      (att.name || "file").slice(0, 4)
    )}</div>`;
    if (isImageAttachment(att) && window.statsApi?.readAttachmentPreview) {
      try {
        const dataUrl = await window.statsApi.readAttachmentPreview(att.sha256);
        if (dataUrl) {
          const mime = att.mime?.startsWith("image/")
            ? att.mime
            : "image/png";
          const src = dataUrl.replace(
            /^data:application\/octet-stream/,
            `data:${mime}`
          );
          thumb = `<div class="detail-attach-thumb"><img src="${src}" alt="" /></div>`;
        }
      } catch {
        // keep placeholder
      }
    }
    parts.push(`
      <div class="detail-attach-item" data-sha="${escapeHtml(att.sha256)}">
        ${thumb}
        <div>
          <div class="detail-attach-name" title="${escapeHtml(att.name)}">${escapeHtml(
            att.name
          )}</div>
          <div class="detail-attach-size">${escapeHtml(formatBytes(att.size))}</div>
        </div>
        <div class="detail-attach-actions">
          <button class="ghost-btn" type="button" data-open-attach="${escapeHtml(
            att.sha256
          )}" data-i18n-skip="1">${escapeHtml(t("stats.detail_open_file"))}</button>
          <button class="ghost-btn" type="button" data-remove-attach="${escapeHtml(
            att.sha256
          )}" data-i18n-skip="1">${escapeHtml(t("stats.detail_remove_file"))}</button>
        </div>
      </div>`);
  }
  detailAttachList.innerHTML = parts.join("");
}

async function openDetailPanel(sessionId) {
  if (prefs.mini) return;
  const session = sessionsCache.find((s) => s.id === sessionId);
  if (!session || session.isGap) return;

  detailSessionId = sessionId;
  {
    const list = Array.isArray(session.attachments)
      ? session.attachments
      : [];
    const seen = new Set();
    detailAttachments = list.filter((att) => {
      const sha = String(att?.sha256 || "").toLowerCase();
      if (!sha || seen.has(sha)) return false;
      seen.add(sha);
      return true;
    });
  }
  const start = session.startedAt
    ? formatClock(new Date(session.startedAt))
    : t("common.dash");
  const end = formatClock(sessionTime(session));
  if (detailTitle) detailTitle.textContent = session.note || t("common.unnamed");
  if (detailMeta) {
    detailMeta.textContent = `${start} → ${end} · ${formatDuration(
      sessionMinutes(session)
    )}`;
  }
  if (detailNoteInput) detailNoteInput.value = session.note || "";
  if (detailBodyInput) detailBodyInput.value = session.details || "";
  detailTags = Tags.normalizeTagList
    ? Tags.normalizeTagList(session.tags)
    : Array.isArray(session.tags)
      ? [...session.tags]
      : [];
  // Pull any leftover #tags from the title into chips.
  if (Tags.extractTagsFromNote && detailNoteInput) {
    const extracted = Tags.extractTagsFromNote(detailNoteInput.value, detailTags);
    detailTags = extracted.tags;
    detailNoteInput.value = extracted.note;
  }
  renderDetailTags();
  hideDetailTagSuggest();
  const privateToggle = document.getElementById("detailPrivateToggle");
  if (privateToggle instanceof HTMLInputElement) {
    privateToggle.checked = Boolean(session.isPrivate);
  }
  detailOverlay?.classList.remove("hidden");
  detailOverlay?.setAttribute("aria-hidden", "false");
  await renderDetailAttachments();
  detailBodyInput?.focus();
}

function refreshRecordsKeepScroll() {
  const listTop = recordListEl?.scrollTop || 0;
  dayTimelineCache = null;
  renderRecords();
  if (recordListEl) recordListEl.scrollTop = listTop;
}

function renderDetailTags() {
  if (!detailTagRow) return;
  detailTags = Tags.normalizeTagList
    ? Tags.normalizeTagList(detailTags)
    : detailTags;
  if (!detailTags.length) {
    detailTagRow.innerHTML = `<span class="muted">${escapeHtml(
      t("stats.detail_tags_empty")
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

function hideDetailTagSuggest() {
  if (!detailTagSuggest) return;
  detailTagSuggest.classList.add("hidden");
  detailTagSuggest.innerHTML = "";
}

async function refreshDetailTagSuggest() {
  const raw = String(detailTagInput?.value || "").trim().replace(/^#+/, "");
  if (!raw) {
    hideDetailTagSuggest();
    return;
  }
  let items = [];
  try {
    items = (await window.statsApi?.suggestTags?.(raw)) || [];
  } catch {
    items = [];
  }
  const typed = Tags.normalizeTagPath ? Tags.normalizeTagPath(raw) : raw;
  if (typed && !items.includes(typed)) items = [typed, ...items].slice(0, 8);
  if (!items.length) {
    hideDetailTagSuggest();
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

function commitDetailTagInput() {
  const raw = String(detailTagInput?.value || "").trim();
  if (!raw) return;
  const extracted = Tags.extractTagsFromNote
    ? Tags.extractTagsFromNote(raw.startsWith("#") ? raw : `#${raw}`, detailTags)
    : {
        note: "",
        tags: Tags.normalizeTagList
          ? Tags.normalizeTagList([
              ...detailTags,
              raw.replace(/^#+/, ""),
            ])
          : [...detailTags, raw.replace(/^#+/, "")],
      };
  detailTags = extracted.tags;
  if (detailTagInput) detailTagInput.value = "";
  hideDetailTagSuggest();
  renderDetailTags();
  schedulePersistDetail(200);
}

async function persistDetailPanel() {
  if (!detailSessionId || detailPersisting) return;
  detailPersisting = true;
  try {
    let note = (detailNoteInput?.value || "").trim() || t("common.unnamed");
    if (Tags.extractTagsFromNote) {
      const extracted = Tags.extractTagsFromNote(note, detailTags);
      note = extracted.note || t("common.unnamed");
      detailTags = extracted.tags;
      if (detailNoteInput) detailNoteInput.value = note === t("common.unnamed") ? "" : note;
      renderDetailTags();
    }
    const details = detailBodyInput?.value || "";
    const privateToggle = document.getElementById("detailPrivateToggle");
    const isPrivate =
      privateToggle instanceof HTMLInputElement
        ? privateToggle.checked
        : Boolean(
            sessionsCache.find((s) => s.id === detailSessionId)?.isPrivate
          );
    if (detailTitle) detailTitle.textContent = note;
    const sessions = await window.statsApi.update({
      id: detailSessionId,
      note,
      details,
      attachments: detailAttachments,
      tags: detailTags,
      isPrivate,
    });
    if (Array.isArray(sessions)) {
      sessionsCache = sessions;
      refreshRecordsKeepScroll();
    }
  } finally {
    detailPersisting = false;
  }
}

function schedulePersistDetail(delayMs = 350) {
  if (!detailSessionId) return;
  if (detailPersistTimer) clearTimeout(detailPersistTimer);
  detailPersistTimer = setTimeout(() => {
    detailPersistTimer = null;
    persistDetailPanel().catch(() => {});
  }, delayMs);
}

async function addAttachmentMetas(metas) {
  if (!Array.isArray(metas) || !metas.length) return;
  const seen = new Set(detailAttachments.map((a) => a.sha256));
  let added = 0;
  for (const att of metas) {
    if (!att?.sha256 || seen.has(att.sha256)) continue;
    seen.add(att.sha256);
    detailAttachments.push(att);
    added += 1;
  }
  if (!added) return;
  await renderDetailAttachments();
  await persistDetailPanel();
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(reader.error || new Error("read failed"));
    reader.readAsDataURL(file);
  });
}

async function importFilesAsAttachments(fileList) {
  const files = [...(fileList || [])].filter(Boolean);
  if (!files.length || !window.statsApi?.saveAttachmentBuffer) return;
  const metas = [];
  for (const file of files) {
    try {
      if (file.size > 10 * 1024 * 1024) continue;
      const base64 = await fileToBase64(file);
      const meta = await window.statsApi.saveAttachmentBuffer({
        name: file.name || `paste-${Date.now()}.bin`,
        mime: file.type || "application/octet-stream",
        base64,
      });
      if (meta) metas.push(meta);
    } catch {
      // skip failed file
    }
  }
  await addAttachmentMetas(metas);
}

async function fillGapFromNote(noteEl, { force = false } = {}) {
  let note = (noteEl.textContent || "").trim();
  if (!note || isGapPlaceholderText(note)) {
    if (!force) return;
    note = t("stats.gap_note");
  }
  const startedAt = noteEl.dataset.started;
  const endedAt = noteEl.dataset.ended;
  const minutes = Number(noteEl.dataset.minutes) || 0;
  const gapKey = noteEl.dataset.id;
  const sessions = await window.statsApi.add({
    note,
    rounds: Math.max(1, Math.round(minutes) || 1),
    minutes,
    startedAt,
    endedAt,
  });
  if (gapKey) {
    await window.statsApi.dismissGap(gapKey);
    dismissedGaps.add(gapKey);
  }
  setSessions(sessions);
}

hourListEl.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  const chip =
    target.closest && target.closest("[data-hour]")
      ? target.closest("[data-hour]")
      : target;
  if (!(chip instanceof HTMLElement) || !chip.dataset.hour) return;
  const nextHour = Number(chip.dataset.hour);
  if (nextHour === selectedHour) return;
  selectedHour = nextHour;
  // Only refresh chips + records; avoid rebuilding calendar timeline.
  renderHours();
  renderRecords();
});

allDayBtn?.addEventListener("click", () => {
  if (selectedHour === "all") return;
  selectedHour = "all";
  renderHours();
  renderRecords();
});

function showAddDetailPrompt(noteEl) {
  if (prefs.mini) return;
  if (!(noteEl instanceof HTMLElement)) return;
  if (noteEl.dataset.gap === "1") return;
  const copy = noteEl.closest(".record-copy");
  const sessionId = noteEl.dataset.id;
  if (!copy || !sessionId) return;
  const session = sessionsCache.find((s) => s.id === sessionId);
  if (!session || String(session.details || "").trim()) return;
  if (copy.querySelector(".record-details")) return;
  const prompt = document.createElement("div");
  prompt.className = "record-details empty";
  prompt.dataset.openDetail = sessionId;
  prompt.title = t("stats.detail_open");
  prompt.textContent = t("stats.detail_add");
  noteEl.insertAdjacentElement("afterend", prompt);
}

function hideAddDetailPrompt(copyEl) {
  if (!(copyEl instanceof HTMLElement)) return;
  const empty = copyEl.querySelector(".record-details.empty");
  empty?.remove();
}

let hideDetailPromptTimer = null;

recordListEl.addEventListener("focusin", (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const noteEl = target.closest(".record-note");
  if (!noteEl) return;
  const copy = noteEl.closest(".record-copy");
  if (hideDetailPromptTimer) {
    clearTimeout(hideDetailPromptTimer);
    hideDetailPromptTimer = null;
  }
  // 只保留当前标题下的空「添加详细备注」；切到下一条时清掉上一条的提示
  recordListEl.querySelectorAll(".record-details.empty").forEach((el) => {
    if (copy && copy.contains(el)) return;
    el.remove();
  });
  showAddDetailPrompt(noteEl);
});

recordListEl.addEventListener("focusout", (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const copy = target.closest(".record-copy");
  if (!copy) return;
  if (hideDetailPromptTimer) clearTimeout(hideDetailPromptTimer);
  hideDetailPromptTimer = setTimeout(() => {
    hideDetailPromptTimer = null;
    const active = document.activeElement;
    if (active instanceof Node && copy.contains(active)) return;
    // Keep the prompt if the user is clicking it (mousedown → blur → click).
    if (copy.querySelector(".record-details.empty:hover")) return;
    // 焦点已落到另一条标题时，由对方的 focusin 负责清理；这里仍清掉本条
    hideAddDetailPrompt(copy);
  }, 180);
});

recordListEl.addEventListener("mousedown", (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const prompt = target.closest(".record-details.empty");
  if (!(prompt instanceof HTMLElement)) return;
  // Prevent title blur from removing the row before click opens the panel.
  event.preventDefault();
});

recordListEl.addEventListener("click", async (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;

  const openAttach = target.closest("[data-open-attach]");
  if (openAttach instanceof HTMLElement && openAttach.dataset.openAttach) {
    event.preventDefault();
    event.stopPropagation();
    const sha = openAttach.dataset.openAttach;
    const name = openAttach.getAttribute("data-attach-name") || "";
    await window.statsApi?.openAttachment?.(sha, name);
    return;
  }

  const detailBtn = target.closest("[data-open-detail]");
  if (detailBtn instanceof HTMLElement && detailBtn.dataset.openDetail) {
    event.preventDefault();
    event.stopPropagation();
    await openDetailPanel(detailBtn.dataset.openDetail);
    return;
  }

  const dismissBtn = target.closest("[data-dismiss-gap]");
  if (dismissBtn instanceof HTMLElement && dismissBtn.dataset.dismissGap) {
    event.preventDefault();
    event.stopPropagation();
    const id = dismissBtn.dataset.dismissGap;
    await window.statsApi.dismissGap(id);
    dismissedGaps.add(id);
    dayTimelineCache = null;
    renderRecords();
    return;
  }

  const fillBtn = target.closest("[data-fill-gap]");
  if (fillBtn instanceof HTMLElement && fillBtn.dataset.fillGap) {
    event.preventDefault();
    event.stopPropagation();
    const article = fillBtn.closest(".record");
    const noteEl = article?.querySelector(".record-note");
    if (noteEl instanceof HTMLElement) {
      await fillGapFromNote(noteEl, { force: true });
    }
  }
});

detailCloseBtn?.addEventListener("click", () => {
  if (detailPersistTimer) {
    clearTimeout(detailPersistTimer);
    detailPersistTimer = null;
  }
  persistDetailPanel()
    .catch(() => {})
    .finally(() => closeDetailPanel());
});
detailOverlay?.addEventListener("click", (event) => {
  if (event.target !== detailOverlay) return;
  if (detailPersistTimer) {
    clearTimeout(detailPersistTimer);
    detailPersistTimer = null;
  }
  persistDetailPanel()
    .catch(() => {})
    .finally(() => closeDetailPanel());
});
detailNoteInput?.addEventListener("input", () => schedulePersistDetail());
detailBodyInput?.addEventListener("input", () => schedulePersistDetail());
document
  .getElementById("detailPrivateToggle")
  ?.addEventListener("change", () => schedulePersistDetail(120));
detailAddAttachBtn?.addEventListener("click", async () => {
  if (!window.statsApi?.pickAttachments) return;
  const added = await window.statsApi.pickAttachments();
  await addAttachmentMetas(added);
});
detailAttachList?.addEventListener("click", async (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const openBtn = target.closest("[data-open-attach]");
  if (openBtn instanceof HTMLElement && openBtn.dataset.openAttach) {
    const sha = openBtn.dataset.openAttach;
    const att = detailAttachments.find((a) => a.sha256 === sha);
    await window.statsApi?.openAttachment?.(sha, att?.name);
    return;
  }
  const removeBtn = target.closest("[data-remove-attach]");
  if (removeBtn instanceof HTMLElement && removeBtn.dataset.removeAttach) {
    const sha = removeBtn.dataset.removeAttach;
    detailAttachments = detailAttachments.filter((a) => a.sha256 !== sha);
    await renderDetailAttachments();
    await persistDetailPanel();
  }
});

let detailPasteBusy = false;

async function handleDetailClipboard(event) {
  if (!detailSessionId || detailPasteBusy) return;
  const clipboard = event.clipboardData;
  if (!clipboard) return;
  const files = [];
  const seen = new Set();
  const pushFile = (file) => {
    if (!file) return;
    const key = `${file.name}|${file.size}|${file.type}|${file.lastModified || 0}`;
    if (seen.has(key)) return;
    seen.add(key);
    files.push(file);
  };
  if (clipboard.files?.length) {
    for (const file of clipboard.files) pushFile(file);
  }
  if (clipboard.items?.length) {
    for (const item of clipboard.items) {
      if (item.kind === "file") pushFile(item.getAsFile());
    }
  }
  if (!files.length) return;
  event.preventDefault();
  event.stopPropagation();
  if (typeof event.stopImmediatePropagation === "function") {
    event.stopImmediatePropagation();
  }
  detailPasteBusy = true;
  try {
    await importFilesAsAttachments(files);
  } finally {
    detailPasteBusy = false;
  }
}

detailPanel?.addEventListener(
  "paste",
  (event) => {
    handleDetailClipboard(event).catch(() => {});
  },
  true
);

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
  if (detailPasteBusy) return;
  const files = event.dataTransfer?.files;
  if (!files?.length) return;
  detailPasteBusy = true;
  importFilesAsAttachments(files)
    .catch(() => {})
    .finally(() => {
      detailPasteBusy = false;
    });
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && detailSessionId) {
    if (detailPersistTimer) {
      clearTimeout(detailPersistTimer);
      detailPersistTimer = null;
    }
    persistDetailPanel()
      .catch(() => {})
      .finally(() => closeDetailPanel());
  }
});

recordListEl.addEventListener("focusin", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (!target.classList.contains("record-note")) return;
  // Flatten highlight marks before editing (preserve caret).
  if (target.querySelector(".search-hit")) {
    const offset = getCaretTextOffset(target);
    target.textContent = target.textContent || "";
    setCaretTextOffset(target, offset);
  }
  if (target.dataset.gap !== "1") return;
  const text = (target.textContent || "").trim();
  if (isGapPlaceholderText(text)) {
    target.textContent = "";
    target.dataset.placeholder = "1";
  }
});

recordListEl.addEventListener("focusout", async (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (!target.classList.contains("record-note")) return;

  const sessionId = target.dataset.id;
  if (!sessionId) return;
  if (target.dataset.gap === "1") {
    const text = (target.textContent || "").trim();
    if (!text) {
      target.textContent = gapPlaceholder();
      return;
    }
    await fillGapFromNote(target);
    return;
  }
  await saveNote(sessionId, target.textContent || "");
});

recordListEl.addEventListener("keydown", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (!target.classList.contains("record-note")) return;
  if (event.key !== "Enter") return;

  // Ctrl/Cmd+Enter or Shift+Enter → newline (same as main window)
  if (event.ctrlKey || event.metaKey || event.shiftKey) {
    event.preventDefault();
    document.execCommand("insertLineBreak");
    return;
  }

  event.preventDefault();
  target.blur();
});

dateLabel.addEventListener("click", (event) => {
  event.stopPropagation();
  setCalendarOpen(!calendarOpen);
});

calPrevMonth.addEventListener("click", (event) => {
  event.stopPropagation();
  calendarMonth = new Date(
    calendarMonth.getFullYear(),
    calendarMonth.getMonth() - 1,
    1
  );
  renderCalendar();
});

calNextMonth.addEventListener("click", (event) => {
  event.stopPropagation();
  calendarMonth = new Date(
    calendarMonth.getFullYear(),
    calendarMonth.getMonth() + 1,
    1
  );
  renderCalendar();
});

calDays.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (!target.dataset.date || target.disabled) return;
  selectedDate = target.dataset.date;
  selectedHour = null;
  setCalendarOpen(false);
  render();
});

homeBtn?.addEventListener("click", () => {
  jumpToNow();
});

prevDayBtn.addEventListener("click", () => {
  const prev = neighborDate(selectedDate, -1);
  if (!prev) return;
  selectedDate = prev;
  selectedHour = null;
  render();
});

nextDayBtn.addEventListener("click", () => {
  const next = neighborDate(selectedDate, 1);
  if (!next) return;
  selectedDate = next;
  selectedHour = null;
  render();
});

searchBtn?.addEventListener("click", () => {
  if (prefs.mini) {
    patchPrefs({ mini: false }).then(() => setSearchOpen(true));
    return;
  }
  setSearchOpen(!searchOpen);
});

searchClearBtn?.addEventListener("click", () => {
  setSearchOpen(false);
});

searchInput?.addEventListener("input", () => {
  searchQuery = searchInput.value || "";
  renderRecords();
});

searchInput?.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.preventDefault();
    setSearchOpen(false);
  }
});

function renderPrefs() {
  miniBtn.classList.toggle("active", Boolean(prefs.mini));
  miniBtn.title = prefs.mini ? t("stats.mini_exit") : t("stats.mini");
  miniBtn.setAttribute("aria-label", miniBtn.title);
  searchBtn?.classList.toggle("active", searchOpen);
  searchBtn?.setAttribute("title", t("stats.search"));
  searchBtn?.setAttribute("aria-label", t("stats.search"));
  deviceBtn.classList.toggle("active", Boolean(prefs.showDevice));
  deviceBtn.title = prefs.showDevice
    ? t("stats.device_hide")
    : t("stats.device_show");
  deviceBtn.setAttribute("aria-label", deviceBtn.title);
  lockBtn.classList.toggle("active", Boolean(prefs.locked));
  lockBtn.title = prefs.locked ? t("stats.unlock") : t("stats.lock");
  lockBtn.setAttribute("aria-label", lockBtn.title);
  topBtn.classList.toggle("active", Boolean(prefs.alwaysOnTop));
  topBtn.title = prefs.alwaysOnTop ? t("stats.top_off") : t("stats.top");
  topBtn.setAttribute("aria-label", topBtn.title);
  opacityBtn.classList.toggle("active", prefs.opacity < 0.999);
  opacityBtn.textContent = `${Math.round(prefs.opacity * 100)}`;
  opacityBtn.title = t("stats.opacity", {
    n: Math.round(prefs.opacity * 100),
  });
  document.body.classList.toggle("locked", Boolean(prefs.locked));
  document.body.classList.toggle("mini", Boolean(prefs.mini));
  if (prefs.mini) {
    setCalendarOpen(false);
    if (searchOpen) setSearchOpen(false);
  }
  navLineEl?.classList.toggle("hidden", searchOpen || Boolean(prefs.mini));
  render();
}

async function patchPrefs(patch) {
  prefs = await window.statsApi.setPrefs(patch);
  renderPrefs();
}

miniBtn.addEventListener("click", () => {
  patchPrefs({ mini: !prefs.mini });
});

deviceBtn.addEventListener("click", () => {
  patchPrefs({ showDevice: !prefs.showDevice });
});

lockBtn.addEventListener("click", () => {
  patchPrefs({ locked: !prefs.locked });
});

topBtn.addEventListener("click", () => {
  patchPrefs({ alwaysOnTop: !prefs.alwaysOnTop });
});

opacityBtn.addEventListener("click", () => {
  const current = Math.round(prefs.opacity * 100) / 100;
  const index = OPACITY_STEPS.findIndex((v) => Math.abs(v - current) < 0.01);
  const next = OPACITY_STEPS[(index + 1) % OPACITY_STEPS.length];
  patchPrefs({ opacity: next });
});

closeBtn.addEventListener("click", () => {
  window.statsApi?.close?.();
});

if (window.statsApi?.onPrefs) {
  window.statsApi.onPrefs((next) => {
    prefs = next;
    if (next?.locale) {
      setLocale(next.locale);
      applyI18n();
      document.title = t("stats.title");
    }
    renderPrefs();
  });
}

if (window.statsApi?.onChanged) {
  window.statsApi.onChanged((payload) => {
    if (payload?.locale) applyLocale(payload.locale);
  });
}

if (window.statsApi?.onLocaleChange) {
  window.statsApi.onLocaleChange((locale) => applyLocale(locale));
}

applyLocale("en");

window.statsApi.getPrefs().then((next) => {
  prefs = { mini: false, showDevice: false, locked: false, ...next };
  if (next?.locale) {
    setLocale(next.locale);
    applyI18n();
    document.title = t("stats.title");
  }
  renderPrefs();
});

window.statsApi.getDismissedGaps?.().then((ids) => {
  dismissedGaps = new Set(Array.isArray(ids) ? ids : []);
  render();
});

document.addEventListener("click", (event) => {
  if (!calendarOpen) return;
  const target = event.target;
  if (!(target instanceof Node)) return;
  if (calendarPop.contains(target) || dateLabel.contains(target)) return;
  setCalendarOpen(false);
});

// Refresh today progress while stats stay open.
setInterval(() => {
  if (document.hidden) return;
  if (prefs.mini) return;
  renderHours();
  if (calendarOpen) renderCalendar();
}, 30_000);

if (window.statsApi?.onData) {
  window.statsApi.onData((sessions) => setSessions(sessions));
}

detailTagRow?.addEventListener("click", (event) => {
  const btn = event.target.closest?.("[data-remove-tag]");
  if (!btn) return;
  const tag = btn.getAttribute("data-remove-tag");
  detailTags = detailTags.filter((t) => t !== tag);
  renderDetailTags();
  schedulePersistDetail(200);
});

detailTagInput?.addEventListener("input", () => {
  refreshDetailTagSuggest().catch(() => {});
});

detailTagInput?.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === "," || event.key === " ") {
    if (String(detailTagInput.value || "").trim()) {
      event.preventDefault();
      commitDetailTagInput();
    }
  } else if (event.key === "Escape") {
    hideDetailTagSuggest();
  }
});

detailTagSuggest?.addEventListener("click", (event) => {
  const btn = event.target.closest?.("[data-tag]");
  if (!btn) return;
  if (detailTagInput) detailTagInput.value = btn.getAttribute("data-tag") || "";
  commitDetailTagInput();
});

async function loadTagsManager() {
  try {
    const data = await window.statsApi?.getTagsCatalog?.();
    tagsCatalogCache = Tags.normalizeCatalog
      ? Tags.normalizeCatalog(data?.catalog)
      : Array.isArray(data?.catalog)
        ? data.catalog
        : [];
  } catch {
    tagsCatalogCache = [];
  }
  renderTagsManager();
}

function catalogPathMap(nodes) {
  const map = new Map();
  if (Tags.catalogPaths && Tags.normalizeCatalog) {
    // rebuild via ensure: use path from tree by walking
  }
  const byId = new Map((nodes || []).map((n) => [n.id, n]));
  function pathOf(node, guard = new Set()) {
    if (!node || guard.has(node.id)) return "";
    guard.add(node.id);
    if (!node.parentId) return node.name;
    const parent = byId.get(node.parentId);
    const pp = parent ? pathOf(parent, guard) : "";
    return pp ? `${pp}/${node.name}` : node.name;
  }
  for (const n of nodes || []) {
    map.set(n.id, pathOf(n));
  }
  return map;
}

function renderTagsManager() {
  if (!tagsManagerList) return;
  const nodes = Tags.normalizeCatalog
    ? Tags.normalizeCatalog(tagsCatalogCache)
    : tagsCatalogCache;
  tagsCatalogCache = nodes;
  const paths = catalogPathMap(nodes);
  const sorted = [...nodes].sort((a, b) =>
    String(paths.get(a.id) || a.name).localeCompare(
      String(paths.get(b.id) || b.name),
      "zh"
    )
  );
  if (!sorted.length) {
    tagsManagerList.innerHTML = `<div class="muted">${escapeHtml(
      t("stats.tags_empty")
    )}</div>`;
    return;
  }
  const options = [
    `<option value="">${escapeHtml(t("stats.tags_no_parent"))}</option>`,
    ...sorted.map(
      (n) =>
        `<option value="${escapeHtml(n.id)}">${escapeHtml(
          paths.get(n.id) || n.name
        )}</option>`
    ),
  ].join("");
  tagsManagerList.innerHTML = sorted
    .map((n) => {
      const depth = String(paths.get(n.id) || "").split("/").length - 1;
      return `<div class="tags-manager-row" data-id="${escapeHtml(
        n.id
      )}" style="padding-left:${8 + depth * 14}px">
        <input class="tags-manager-name" data-id="${escapeHtml(
          n.id
        )}" value="${escapeHtml(n.name)}" maxlength="40" />
        <select class="tags-manager-parent" data-id="${escapeHtml(n.id)}">
          ${options.replace(
            `value="${escapeHtml(n.parentId || "")}"`,
            `value="${escapeHtml(n.parentId || "")}" selected`
          )}
        </select>
        <button type="button" class="ghost-btn" data-delete-tag="${escapeHtml(
          n.id
        )}">${escapeHtml(t("stats.tags_delete"))}</button>
      </div>`;
    })
    .join("");
  // Fix selected parent options properly
  tagsManagerList.querySelectorAll(".tags-manager-parent").forEach((sel) => {
    const id = sel.getAttribute("data-id");
    const node = nodes.find((n) => n.id === id);
    if (!node) return;
    sel.value = node.parentId || "";
    // Cannot be own parent
    [...sel.options].forEach((opt) => {
      if (opt.value === id) opt.disabled = true;
    });
  });
}

async function saveTagsManager(nextNodes) {
  const result = await window.statsApi?.setTagsCatalog?.(nextNodes);
  tagsCatalogCache = Tags.normalizeCatalog
    ? Tags.normalizeCatalog(result?.catalog ?? nextNodes)
    : nextNodes;
  if (Array.isArray(result?.sessions) || true) {
    try {
      const sessions = await window.statsApi.list();
      if (Array.isArray(sessions)) {
        sessionsCache = sessions;
        refreshRecordsKeepScroll();
      }
    } catch {
      /* ignore */
    }
  }
  renderTagsManager();
}

openTagsManagerBtn?.addEventListener("click", () => {
  tagsManagerOverlay?.classList.remove("hidden");
  tagsManagerOverlay?.setAttribute("aria-hidden", "false");
  loadTagsManager().catch(() => {});
});

tagsManagerCloseBtn?.addEventListener("click", () => {
  tagsManagerOverlay?.classList.add("hidden");
  tagsManagerOverlay?.setAttribute("aria-hidden", "true");
});

tagsManagerOverlay?.addEventListener("click", (event) => {
  if (event.target === tagsManagerOverlay) {
    tagsManagerOverlay.classList.add("hidden");
    tagsManagerOverlay.setAttribute("aria-hidden", "true");
  }
});

tagsManagerAddBtn?.addEventListener("click", async () => {
  const name = Tags.normalizeTagSegment
    ? Tags.normalizeTagSegment(tagsManagerNewName?.value)
    : String(tagsManagerNewName?.value || "").trim();
  if (!name) return;
  const id = Tags.newTagId ? Tags.newTagId() : `t_${Date.now()}`;
  const next = [
    ...tagsCatalogCache,
    { id, name, parentId: null },
  ];
  if (tagsManagerNewName) tagsManagerNewName.value = "";
  await saveTagsManager(next);
});

tagsManagerList?.addEventListener("change", async (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  const id = target.getAttribute("data-id");
  if (!id) return;
  const next = tagsCatalogCache.map((n) => ({ ...n }));
  const node = next.find((n) => n.id === id);
  if (!node) return;
  if (target.classList.contains("tags-manager-name")) {
    const name = Tags.normalizeTagSegment
      ? Tags.normalizeTagSegment(target.value)
      : String(target.value || "").trim();
    if (!name) return;
    node.name = name;
  } else if (target.classList.contains("tags-manager-parent")) {
    const parentId = target.value || null;
    node.parentId = parentId === id ? null : parentId;
  } else {
    return;
  }
  await saveTagsManager(next);
});

tagsManagerList?.addEventListener("click", async (event) => {
  const btn = event.target.closest?.("[data-delete-tag]");
  if (!btn) return;
  const id = btn.getAttribute("data-delete-tag");
  const next = tagsCatalogCache
    .filter((n) => n.id !== id)
    .map((n) => ({
      ...n,
      parentId: n.parentId === id ? null : n.parentId,
    }));
  await saveTagsManager(next);
});

window.statsApi.list().then(setSessions);
