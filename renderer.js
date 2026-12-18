const { t, applyI18n, setLocale } = window.TickNoteI18n;

const DURATION_MS = 60_000;
const CIRCUMFERENCE = 2 * Math.PI * 42;

const timeEl = document.getElementById("time");
const ringEl = document.getElementById("ringProgress");
const widgetEl = document.getElementById("widget");
const loopCountEl = document.getElementById("loopCount");
const resetBtn = document.getElementById("resetBtn");
const noteInput = document.getElementById("noteInput");
const detailsInput = document.getElementById("detailsInput");
const detailsWrap = document.getElementById("detailsWrap");
const attachRow = document.getElementById("attachRow");
const tagRow = document.getElementById("tagRow");
const tagSuggest = document.getElementById("tagSuggest");
const statsBtn = document.getElementById("statsBtn");
const tickBtn = document.getElementById("tickBtn");
const Tags = window.TickNoteTags || {};

ringEl.style.strokeDasharray = String(CIRCUMFERENCE);

/** @type {AudioContext | null} */
let audioCtx = null;
/** Elapsed from session start (wall clock; sleep/lock still count). */
let activeElapsedMs = 0;
let sessionStartedAt = new Date();
let completedLoops = 0;
let lastDisplaySec = -1;
let lastCompletedLoops = -1;
let zeroHoldUntil = 0;
let tickSoundEnabled = true;
let alertCueEnabled = true;
let resetting = false;
let lastDraftSaveAt = 0;
/** @type {Array<{id:string,name:string,mime:string,size:number,sha256:string,createdAt:string}>} */
let draftAttachments = [];
/** @type {string[]} */
let draftTags = [];
let tagSuggestItems = [];
let tagSuggestIndex = -1;

function applyLocale(locale) {
  setLocale(locale || "en");
  applyI18n();
  renderTickButton();
  const label = timeEl?.textContent || "1:00";
  updateTray(label, completedLoops);
}

function ensureAudio() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx?.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
}

function beep(frequency, durationMs, gainValue, type = "sine") {
  ensureAudio();
  if (!audioCtx) return;

  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = type;
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainValue, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);

  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + durationMs / 1000 + 0.02);
}

function playTick(isEvenSecond) {
  if (!tickSoundEnabled) return;
  if (isEvenSecond) {
    beep(1180, 28, 0.07, "triangle");
  } else {
    beep(880, 32, 0.055, "triangle");
  }
}

function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function setPhase(remainingSec) {
  widgetEl.classList.remove("warn", "danger");
  if (remainingSec <= 3) {
    widgetEl.classList.add("danger");
  } else if (remainingSec <= 10) {
    widgetEl.classList.add("warn");
  }
}

function playAlertCue(remainingSec) {
  if (!alertCueEnabled) return;
  if (remainingSec === 3) beep(660, 120, 0.18);
  else if (remainingSec === 2) beep(740, 120, 0.2);
  else if (remainingSec === 1) beep(880, 140, 0.24);
  else if (remainingSec === 0) {
    beep(523.25, 90, 0.2);
    setTimeout(() => beep(784, 220, 0.24), 110);
  }
}

function updateTray(timeLabel, loops) {
  if (window.countdownApi?.setTrayLabel) {
    window.countdownApi.setTrayLabel(
      t("main.tray_label", { time: timeLabel, loops })
    );
  }
}

function renderLoopCount(loops) {
  loopCountEl.textContent = String(Math.max(0, Number(loops) || 0));
}

function syncActiveElapsed() {
  // Rounds and display follow wall-clock start→now (same basis as saved minutes).
  activeElapsedMs = Math.max(0, Date.now() - sessionStartedAt.getTime());
  return activeElapsedMs;
}

function currentMinutes() {
  return Math.round((activeElapsedMs / 60_000) * 10) / 10;
}

function normalizeDraftTags(list) {
  return Tags.normalizeTagList
    ? Tags.normalizeTagList(list)
    : (Array.isArray(list) ? list : []).map(String).filter(Boolean);
}

function renderTagRow() {
  if (!tagRow) return;
  const tags = normalizeDraftTags(draftTags);
  draftTags = tags;
  if (!tags.length) {
    tagRow.classList.add("hidden");
    tagRow.innerHTML = "";
    syncWidgetHeight();
    return;
  }
  tagRow.classList.remove("hidden");
  tagRow.innerHTML = tags
    .map(
      (tag) =>
        `<span class="tag-chip" data-tag="${escapeAttr(tag)}"><span class="tag-chip-text">#${escapeHtml(
          tag
        )}</span><button type="button" class="tag-chip-x" data-remove-tag="${escapeAttr(
          tag
        )}" aria-label="Remove">×</button></span>`
    )
    .join("");
  syncWidgetHeight();
}

function escapeHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(s) {
  return escapeHtml(s).replace(/'/g, "&#39;");
}

function hideTagSuggest() {
  if (!tagSuggest) return;
  tagSuggest.classList.add("hidden");
  tagSuggest.innerHTML = "";
  tagSuggestItems = [];
  tagSuggestIndex = -1;
}

function renderTagSuggest(items) {
  if (!tagSuggest) return;
  tagSuggestItems = items || [];
  tagSuggestIndex = tagSuggestItems.length ? 0 : -1;
  if (!tagSuggestItems.length) {
    hideTagSuggest();
    return;
  }
  tagSuggest.classList.remove("hidden");
  tagSuggest.innerHTML = tagSuggestItems
    .map(
      (path, i) =>
        `<button type="button" class="tag-suggest-item${
          i === tagSuggestIndex ? " is-active" : ""
        }" data-tag="${escapeAttr(path)}" role="option">#${escapeHtml(
          path
        )}</button>`
    )
    .join("");
}

function activeHashtagQuery() {
  const value = noteInput?.value || "";
  const start = noteInput?.selectionStart ?? value.length;
  const before = value.slice(0, start);
  const match = before.match(/(^|[\s，,、；;])#([^\s#]*)$/);
  if (!match) return null;
  return { query: match[2] || "", full: match[0], lead: match[1] || "" };
}

async function refreshTagSuggest() {
  const ctx = activeHashtagQuery();
  if (!ctx) {
    hideTagSuggest();
    return;
  }
  let items = [];
  try {
    if (window.countdownApi?.suggestTags) {
      items = await window.countdownApi.suggestTags(ctx.query);
    } else if (Tags.suggestTags) {
      items = Tags.suggestTags([], ctx.query, 8);
    }
  } catch {
    items = [];
  }
  // Always offer the typed path itself when non-empty
  const typed = Tags.normalizeTagPath
    ? Tags.normalizeTagPath(ctx.query)
    : String(ctx.query || "").trim();
  if (typed && !items.includes(typed)) items = [typed, ...items].slice(0, 8);
  renderTagSuggest(items);
}

function applySuggestedTag(path) {
  const ctx = activeHashtagQuery();
  if (!noteInput) return;
  const norm = Tags.normalizeTagPath
    ? Tags.normalizeTagPath(path)
    : String(path || "").trim();
  if (!norm) return;
  if (ctx) {
    const start = noteInput.selectionStart ?? noteInput.value.length;
    const before = noteInput.value.slice(0, start);
    const after = noteInput.value.slice(start);
    const replaced = before.replace(/(^|[\s，,、；;])#[^\s#]*$/, `$1`);
    noteInput.value = `${replaced}${after}`.replace(/[ \t]{2,}/g, " ");
  }
  draftTags = normalizeDraftTags([...draftTags, norm]);
  renderTagRow();
  hideTagSuggest();
  persistDraft();
  noteInput.focus();
}

function harvestTagsFromNoteInput() {
  if (!Tags.extractTagsFromNote) {
    return {
      note: (noteInput?.value || "").trim(),
      tags: normalizeDraftTags(draftTags),
    };
  }
  const extracted = Tags.extractTagsFromNote(
    noteInput?.value || "",
    draftTags
  );
  draftTags = normalizeDraftTags(extracted.tags);
  if (noteInput && noteInput.value !== extracted.note) {
    noteInput.value = extracted.note;
  }
  renderTagRow();
  return extracted;
}

function buildDraftPayload() {
  const endedAt = new Date();
  // Duration always follows wall-clock start/end (source of truth).
  const minutes = Math.max(
    0,
    Math.round(((endedAt.getTime() - sessionStartedAt.getTime()) / 60_000) * 10) /
      10
  );
  const extracted = harvestTagsFromNoteInput();
  return {
    note: extracted.note || t("common.unnamed"),
    details: (detailsInput?.value || "").trim(),
    attachments: draftAttachments,
    tags: extracted.tags,
    rounds: completedLoops,
    minutes,
    startedAt: sessionStartedAt.toISOString(),
    endedAt: endedAt.toISOString(),
  };
}

function isImageAttachment(att) {
  if (String(att?.mime || "").startsWith("image/")) return true;
  return /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(String(att?.name || ""));
}

function syncDetailsVisibility() {
  if (!detailsWrap) return;
  const noteHasContent = Boolean((noteInput?.value || "").trim());
  const detailsHasContent = Boolean((detailsInput?.value || "").trim());
  // Show details once the short title has content (or details already written).
  const show = noteHasContent || detailsHasContent;
  detailsWrap.classList.toggle("hidden", !show);
}

function dedupeAttachmentsBySha(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).filter((att) => {
    const sha = String(att?.sha256 || "").toLowerCase();
    if (!sha || seen.has(sha)) return false;
    seen.add(sha);
    return true;
  });
}

async function renderAttachRow() {
  if (!attachRow) return;
  draftAttachments = dedupeAttachmentsBySha(draftAttachments);
  if (!draftAttachments.length) {
    attachRow.classList.add("hidden");
    attachRow.innerHTML = "";
    syncWidgetHeight();
    return;
  }
  attachRow.classList.remove("hidden");
  const parts = [];
  for (const att of draftAttachments) {
    const label = (att.name || "file").slice(0, 8);
    if (isImageAttachment(att) && window.countdownApi?.readAttachmentPreview) {
      parts.push(
        `<button type="button" class="attach-chip image" data-open-sha="${att.sha256}" data-name="${att.name || ""}" title="${att.name || ""}">
          <span data-thumb-sha="${att.sha256}">${label.slice(0, 1)}</span>
          <span class="attach-remove" data-remove-sha="${att.sha256}" title="×">×</span>
        </button>`
      );
    } else {
      parts.push(
        `<button type="button" class="attach-chip file" data-open-sha="${att.sha256}" data-name="${att.name || ""}" title="${att.name || ""}">
          <span>${label}</span>
          <span class="attach-remove" data-remove-sha="${att.sha256}" title="×">×</span>
        </button>`
      );
    }
  }
  attachRow.innerHTML = parts.join("");
  for (const node of attachRow.querySelectorAll("[data-thumb-sha]")) {
    const sha = node.getAttribute("data-thumb-sha");
    if (!sha) continue;
    try {
      const dataUrl = await window.countdownApi.readAttachmentPreview(sha);
      if (!dataUrl) continue;
      const mime = "image/png";
      const src = dataUrl.replace(
        /^data:application\/octet-stream/,
        `data:${mime}`
      );
      node.outerHTML = `<img src="${src}" alt="" />`;
    } catch {
      // keep placeholder
    }
  }
  syncWidgetHeight();
}

function autoGrowTextarea(el, { minHeight, maxHeight }) {
  if (!el) return;
  // Grow from the min height — collapsing to 0px makes empty textareas
  // report a multi-line scrollHeight on Windows.
  el.style.height = `${minHeight}px`;
  el.style.overflowY = "hidden";
  if (!(el.value || "")) {
    return;
  }
  const styles = window.getComputedStyle(el);
  const borderY =
    (parseFloat(styles.borderTopWidth) || 0) +
    (parseFloat(styles.borderBottomWidth) || 0);
  const needed = el.scrollHeight + borderY;
  const next = Math.min(maxHeight, Math.max(minHeight, needed));
  el.style.height = `${next}px`;
  // Only show a scrollbar once content is clamped to max height.
  el.style.overflowY = needed > maxHeight + 1 ? "auto" : "hidden";
}

function syncWidgetHeight() {
  autoGrowTextarea(noteInput, { minHeight: 28, maxHeight: 88 });
  if (detailsInput && !detailsWrap?.classList.contains("hidden")) {
    autoGrowTextarea(detailsInput, { minHeight: 44, maxHeight: 110 });
  }
  const totalHeight = Math.ceil(
    Math.max(document.body.offsetHeight, widgetEl.offsetHeight + 16)
  );
  window.countdownApi?.resizeHeight?.(totalHeight);
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      resolve(result.includes(",") ? result.split(",")[1] : result);
    };
    reader.onerror = () => reject(reader.error || new Error("read failed"));
    reader.readAsDataURL(file);
  });
}

async function importFilesToDraft(fileList) {
  const files = [...(fileList || [])].filter(Boolean);
  if (!files.length || !window.countdownApi?.saveAttachmentBuffer) return;
  let changed = false;
  const seen = new Set(draftAttachments.map((a) => a.sha256));
  for (const file of files) {
    try {
      if (file.size > 10 * 1024 * 1024) continue;
      const base64 = await fileToBase64(file);
      const meta = await window.countdownApi.saveAttachmentBuffer({
        name: file.name || "paste.bin",
        mime: file.type || "application/octet-stream",
        base64,
      });
      if (!meta?.sha256 || seen.has(meta.sha256)) continue;
      seen.add(meta.sha256);
      draftAttachments.push(meta);
      changed = true;
    } catch {
      // skip
    }
  }
  if (!changed) return;
  await renderAttachRow();
  persistDraft(true);
}

let pasteImportBusy = false;

async function handleWidgetClipboard(event) {
  if (pasteImportBusy) return;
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
  pasteImportBusy = true;
  try {
    await importFilesToDraft(files);
  } finally {
    pasteImportBusy = false;
  }
}

function persistDraft(force = false) {
  if (!window.countdownApi?.saveDraft) return;
  const now = Date.now();
  if (!force && now - lastDraftSaveAt < 2000) return;

  const draft = buildDraftPayload();
  // Periodic autosave still waits for a tiny slice; forced quit/hide flush
  // always keeps the open round so relaunch can resume.
  if (!force && draft.minutes < 0.05) return;

  lastDraftSaveAt = now;
  window.countdownApi.saveDraft(draft);
}

function sessionHasUserContent(draft) {
  if (!isBlankNote(draft?.note)) return true;
  if (String(draft?.details || "").trim()) return true;
  if (Array.isArray(draft?.tags) && draft.tags.length > 0) return true;
  return Array.isArray(draft?.attachments) && draft.attachments.length > 0;
}

async function saveCurrentSession() {
  const draft = buildDraftPayload();
  // Do not commit tiny blank「未命名」into history — keep as draft / discard.
  if (draft.minutes < 0.2 || (!sessionHasUserContent(draft) && draft.minutes < 1)) {
    if (draft.minutes >= 0.2 && draft.startedAt) {
      await window.countdownApi?.saveDraft?.(draft);
    } else {
      await window.countdownApi?.clearDraft?.();
    }
    return;
  }

  if (window.countdownApi?.addSession) {
    await window.countdownApi.addSession(draft);
  }
}

async function beginFreshCountdown({ saveFirst = true, beepCue = true } = {}) {
  if (resetting) return;
  resetting = true;
  try {
    if (saveFirst) {
      await saveCurrentSession();
    } else if (window.countdownApi?.clearDraft) {
      await window.countdownApi.clearDraft();
    }
    ensureAudio();
    // Continue from the previous block's end (≈ now after a commit). Prefer
    // wall-clock continuity over a fresh Date() so relaunch/autosave gaps
    // don't open a hole between records.
    sessionStartedAt = new Date();
    activeElapsedMs = 0;
    completedLoops = 0;
    lastDisplaySec = -1;
    lastCompletedLoops = -1;
    zeroHoldUntil = 0;
    lastDraftSaveAt = 0;
    noteInput.value = "";
    if (detailsInput) detailsInput.value = "";
    draftAttachments = [];
    draftTags = [];
    renderTagRow();
    hideTagSuggest();
    syncDetailsVisibility();
    await renderAttachRow();
    syncWidgetHeight();
    renderLoopCount(0);
    updateTray("1:00", 0);
    timeEl.textContent = "1:00";
    setPhase(60);
    ringEl.style.strokeDashoffset = "0";
    // Persist immediately so quit/crash before the 3s autosave still resumes.
    persistDraft(true);
    if (beepCue) beep(640, 70, 0.12);
    noteInput.focus();
  } finally {
    resetting = false;
  }
}

async function resetCountdown() {
  await beginFreshCountdown({ saveFirst: true, beepCue: true });
}

/** Peer device logged a session — restart without saving overlapping local draft. */
async function restartCountdownFromRemote() {
  await beginFreshCountdown({ saveFirst: false, beepCue: true });
}

function update() {
  const totalElapsed = syncActiveElapsed();
  const cycles = Math.floor(totalElapsed / DURATION_MS);
  const elapsed = totalElapsed - cycles * DURATION_MS;
  const remainingMs = DURATION_MS - elapsed;
  let displaySec = Math.ceil(remainingMs / 1000);
  if (displaySec > 60) displaySec = 60;
  const wallNow = Date.now();

  if (cycles > completedLoops) {
    completedLoops = cycles;
    persistDraft(true);
  }

  if (cycles > 0 && elapsed < 16 && zeroHoldUntil < wallNow) {
    zeroHoldUntil = wallNow + 280;
  }
  if (wallNow < zeroHoldUntil) {
    displaySec = 0;
  } else if (displaySec === 0) {
    displaySec = 60;
  }

  const label = formatTime(displaySec);
  timeEl.textContent = label;
  setPhase(displaySec);

  if (completedLoops !== lastCompletedLoops) {
    lastCompletedLoops = completedLoops;
    renderLoopCount(completedLoops);
  }

  const visualElapsed = displaySec === 0 ? DURATION_MS : elapsed;
  const progress = visualElapsed / DURATION_MS;
  ringEl.style.strokeDashoffset = String(CIRCUMFERENCE * progress);

  if (displaySec !== lastDisplaySec) {
    lastDisplaySec = displaySec;
    updateTray(label, completedLoops);
    persistDraft(false);

    if (displaySec > 3) {
      playTick(displaySec % 2 === 0);
    } else {
      playAlertCue(displaySec);
    }
  }

  requestAnimationFrame(update);
}

resetBtn.addEventListener("click", (event) => {
  event.preventDefault();
  event.stopPropagation();
  resetCountdown();
});

resetBtn.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    resetCountdown();
  }
});

statsBtn.addEventListener("click", (event) => {
  event.preventDefault();
  event.stopPropagation();
  persistDraft(true);
  window.countdownApi?.openStats?.();
});

function renderTickButton() {
  if (!tickBtn) return;
  tickBtn.classList.toggle("on", tickSoundEnabled);
  tickBtn.title = tickSoundEnabled ? t("main.tick_on") : t("main.tick_off");
  tickBtn.setAttribute("aria-label", t("main.tick_toggle"));
}

tagRow?.addEventListener("click", (event) => {
  const btn = event.target.closest?.("[data-remove-tag]");
  if (!btn) return;
  const tag = btn.getAttribute("data-remove-tag");
  draftTags = normalizeDraftTags(draftTags.filter((t) => t !== tag));
  renderTagRow();
  persistDraft();
});

tagSuggest?.addEventListener("click", (event) => {
  const btn = event.target.closest?.("[data-tag]");
  if (!btn) return;
  applySuggestedTag(btn.getAttribute("data-tag"));
});

noteInput.addEventListener("keydown", (event) => {
  if (tagSuggest && !tagSuggest.classList.contains("hidden")) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      tagSuggestIndex = Math.min(
        tagSuggestItems.length - 1,
        tagSuggestIndex + 1
      );
      renderTagSuggest(tagSuggestItems);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      tagSuggestIndex = Math.max(0, tagSuggestIndex - 1);
      renderTagSuggest(tagSuggestItems);
      return;
    }
    if (
      (event.key === "Enter" || event.key === "Tab") &&
      tagSuggestIndex >= 0 &&
      tagSuggestItems[tagSuggestIndex]
    ) {
      event.preventDefault();
      applySuggestedTag(tagSuggestItems[tagSuggestIndex]);
      return;
    }
    if (event.key === "Escape") {
      hideTagSuggest();
      return;
    }
  }
  if (event.key !== "Enter") return;
  // Ctrl/Alt/Cmd+Enter → next round (same as plain Enter).
  if (event.ctrlKey || event.altKey || event.metaKey) {
    event.preventDefault();
    resetCountdown();
    return;
  }
  if (event.shiftKey) {
    // Shift+Enter → jump to detailed note when visible.
    event.preventDefault();
    if ((noteInput.value || "").trim()) {
      syncDetailsVisibility();
      syncWidgetHeight();
      detailsInput?.focus();
    }
    return;
  }
  event.preventDefault();
  resetCountdown();
});

detailsInput?.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  if (!(event.ctrlKey || event.altKey || event.metaKey)) return;
  event.preventDefault();
  resetCountdown();
});

tickBtn?.addEventListener("click", async (event) => {
  event.preventDefault();
  event.stopPropagation();
  const next = !tickSoundEnabled;
  if (window.countdownApi?.setTickSoundEnabled) {
    tickSoundEnabled = await window.countdownApi.setTickSoundEnabled(next);
  } else {
    tickSoundEnabled = next;
  }
  renderTickButton();
  if (tickSoundEnabled) ensureAudio();
});

noteInput.addEventListener("input", () => {
  refreshTagSuggest().catch(() => {});
  syncDetailsVisibility();
  syncWidgetHeight();
  persistDraft(true);
});

noteInput.addEventListener("change", () => {
  persistDraft(true);
});

detailsInput?.addEventListener("input", () => {
  syncDetailsVisibility();
  syncWidgetHeight();
  persistDraft(true);
});

detailsInput?.addEventListener("blur", () => {
  syncDetailsVisibility();
  syncWidgetHeight();
});

attachRow?.addEventListener("click", async (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const remove = target.closest("[data-remove-sha]");
  if (remove instanceof HTMLElement && remove.dataset.removeSha) {
    event.preventDefault();
    event.stopPropagation();
    draftAttachments = draftAttachments.filter(
      (a) => a.sha256 !== remove.dataset.removeSha
    );
    await renderAttachRow();
    persistDraft(true);
    return;
  }
  const open = target.closest("[data-open-sha]");
  if (open instanceof HTMLElement && open.dataset.openSha) {
    event.preventDefault();
    await window.countdownApi?.openAttachment?.(
      open.dataset.openSha,
      open.dataset.name || ""
    );
  }
});

// Capture once on the widget — child inputs bubble and used to import twice.
widgetEl?.addEventListener(
  "paste",
  (event) => {
    handleWidgetClipboard(event).catch(() => {});
  },
  true
);

["dragenter", "dragover"].forEach((type) => {
  widgetEl?.addEventListener(type, (event) => {
    event.preventDefault();
    widgetEl.classList.add("drag-over");
  });
});
widgetEl?.addEventListener("dragleave", (event) => {
  if (event.target === widgetEl) widgetEl.classList.remove("drag-over");
});
widgetEl?.addEventListener("drop", (event) => {
  event.preventDefault();
  widgetEl.classList.remove("drag-over");
  if (pasteImportBusy) return;
  if (!event.dataTransfer?.files?.length) return;
  pasteImportBusy = true;
  importFilesToDraft(event.dataTransfer.files)
    .catch(() => {})
    .finally(() => {
      pasteImportBusy = false;
    });
});

if (window.countdownApi?.onReset) {
  window.countdownApi.onReset(() => {
    resetCountdown();
  });
}

if (window.countdownApi?.onRestartFromRemote) {
  window.countdownApi.onRestartFromRemote(() => {
    restartCountdownFromRemote();
  });
}

if (window.countdownApi?.onRebaseDraft) {
  window.countdownApi.onRebaseDraft((draft) => {
    // Keep the typed note; only recount time from the newest record edge.
    applyDraftState(draft, { syncFields: false }).catch(() => {});
  });
}

if (window.countdownApi?.onFlushDraft) {
  window.countdownApi.onFlushDraft(() => {
    persistDraft(true);
  });
}

/** Called by main process on quit: keep the open round as a resumable draft. */
window.__ticknoteFlushForQuit = async function flushForQuit() {
  persistDraft(true);
  // Ensure the IPC round-trip finishes before the process exits.
  try {
    await window.countdownApi?.saveDraft?.(buildDraftPayload());
  } catch {
    // ignore
  }
};

window.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") persistDraft(true);
});

if (window.countdownApi?.onTickSoundChange) {
  window.countdownApi.onTickSoundChange((enabled) => {
    tickSoundEnabled = enabled;
    renderTickButton();
    if (enabled) ensureAudio();
  });
}

if (window.countdownApi?.onAlertCueChange) {
  window.countdownApi.onAlertCueChange((enabled) => {
    alertCueEnabled = Boolean(enabled);
    if (enabled) ensureAudio();
  });
}

if (window.countdownApi?.onLocaleChange) {
  window.countdownApi.onLocaleChange((locale) => applyLocale(locale));
}

if (window.countdownApi?.getLocale) {
  window.countdownApi.getLocale().then((locale) => applyLocale(locale));
} else {
  applyLocale("en");
}

if (window.countdownApi?.getTickSoundEnabled) {
  window.countdownApi.getTickSoundEnabled().then((enabled) => {
    tickSoundEnabled = Boolean(enabled);
    renderTickButton();
  });
} else {
  renderTickButton();
}

if (window.countdownApi?.getAlertCueEnabled) {
  window.countdownApi.getAlertCueEnabled().then((enabled) => {
    alertCueEnabled = Boolean(enabled);
  });
}

document.addEventListener(
  "pointerdown",
  () => {
    ensureAudio();
  },
  { once: true }
);

window.addEventListener("beforeunload", () => {
  persistDraft(true);
});

function blockContextMenu(event) {
  event.preventDefault();
  event.stopPropagation();
  return false;
}

document.addEventListener("contextmenu", blockContextMenu, true);
window.addEventListener("contextmenu", blockContextMenu, true);
document.addEventListener(
  "mouseup",
  (event) => {
    if (event.button === 2) {
      event.preventDefault();
      event.stopPropagation();
    }
  },
  true
);
if (noteInput) {
  noteInput.addEventListener("contextmenu", blockContextMenu, true);
}

function isBlankNote(note) {
  const v = String(note || "").trim();
  if (!v) return true;
  return v === t("common.unnamed") || v === "未命名" || v === "Untitled";
}

const DRAFT_RESUME_MAX_MS = 12 * 60 * 60 * 1000;

async function applyDraftState(draft, { syncFields = true } = {}) {
  if (!draft || typeof draft !== "object" || !draft.startedAt) return false;
  const start = new Date(draft.startedAt);
  if (Number.isNaN(start.getTime())) return false;

  const elapsed = Math.max(0, Date.now() - start.getTime());
  // Main already settles ancient drafts; belt-and-suspenders here so the
  // widget never opens on tens of thousands of rounds.
  if (elapsed > DRAFT_RESUME_MAX_MS) {
    try {
      await window.countdownApi?.clearDraft?.();
    } catch {
      // ignore
    }
    return false;
  }

  sessionStartedAt = start;
  activeElapsedMs = elapsed;
  // Align to wall clock so offline minutes don't replay tick beeps.
  // Prefer recomputed wall cycles; draft.rounds may be stale before rebase.
  completedLoops = Math.floor(activeElapsedMs / DURATION_MS);
  lastDisplaySec = -1;
  lastCompletedLoops = -1;
  zeroHoldUntil = 0;
  lastDraftSaveAt = 0;

  if (syncFields) {
    noteInput.value = isBlankNote(draft.note) ? "" : String(draft.note || "");
    if (detailsInput) detailsInput.value = String(draft.details || "");
    draftAttachments = Array.isArray(draft.attachments)
      ? [...draft.attachments]
      : [];
    draftTags = normalizeDraftTags(draft.tags);
    // Also harvest any leftover #tags still sitting in the restored note.
    harvestTagsFromNoteInput();
    syncDetailsVisibility();
    await renderAttachRow();
    syncWidgetHeight();
  }

  renderLoopCount(completedLoops);
  updateTray(timeEl?.textContent || "1:00", completedLoops);
  return true;
}

async function restoreDraftIfAny() {
  if (!window.countdownApi?.getDraft) return false;
  let draft = null;
  try {
    draft = await window.countdownApi.getDraft();
  } catch {
    return false;
  }
  return applyDraftState(draft, { syncFields: true });
}

renderLoopCount(0);
syncDetailsVisibility();
syncWidgetHeight();

restoreDraftIfAny()
  .catch(() => {})
  .finally(() => {
    requestAnimationFrame(() => {
      syncWidgetHeight();
      requestAnimationFrame(update);
    });
  });
