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
const detailSaveStatus = document.getElementById("detailSaveStatus");
const detailPanel = document.querySelector(".detail-panel");

wireLogout(logoutBtn);

const STATS_FOLD_KEY = "tn_stats_collapsed";

let lastMe = null;
let lastSummary = null;
let lastSessions = null;
/** @type {string | null} */
let detailSessionId = null;
let detailAttachments = [];
let detailPersistTimer = null;
let detailPersisting = false;
let searchQuery = "";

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

function paintSessions() {
  renderSessions(sessionList, lastSessions || [], sessionCount, {
    editable: true,
    authed: true,
    query: searchQuery,
    limit: searchQuery ? 500 : 120,
  });
  hydrateAuthedImages(sessionList);
}

function paintDashboard() {
  renderSummaryCards(summaryCards, lastSummary);
  renderBars(dayChart, lastSummary.days.slice(-21).reverse(), "date", "minutes");
  renderBars(
    hourChart,
    lastSummary.hours.filter((h) => h.minutes > 0),
    "hour",
    "minutes"
  );
  renderBars(deviceChart, lastSummary.devices, "device", "minutes");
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

  welcome.textContent = t("app.welcome", {
    name: me.displayName || me.username,
  });
  if (me.isPublic) {
    publicLink.href = me.publicUrl;
    publicLink.classList.remove("hidden");
  } else {
    publicLink.classList.add("hidden");
  }

  const [summary, sessionsPayload] = await Promise.all([
    api("/api/stats/summary"),
    api("/api/sessions"),
  ]);
  lastSummary = summary;
  lastSessions = sessionsPayload.sessions || [];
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
  if (detailSaveStatus) detailSaveStatus.textContent = "";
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
  await renderDetailAttachments();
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
  return {
    ...current,
    note: (detailNoteInput?.value || "").trim() || t("common.unnamed"),
    details: detailBodyInput?.value || "",
    device: (detailDeviceInput?.value || "").trim(),
    startedAt,
    endedAt,
    minutes,
    isPrivate: Boolean(detailPrivateInput?.checked),
    attachments: detailAttachments,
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

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && detailSessionId) flushAndCloseDetail();
});

window.addEventListener("ticknote:localechange", rerenderCached);

loadDashboard().catch((err) => {
  welcome.textContent = err.message;
});
