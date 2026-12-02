const welcome = document.getElementById("welcome");
const summaryCards = document.getElementById("summaryCards");
const dayChart = document.getElementById("dayChart");
const hourChart = document.getElementById("hourChart");
const deviceChart = document.getElementById("deviceChart");
const sessionList = document.getElementById("sessionList");
const sessionCount = document.getElementById("sessionCount");
const refreshBtn = document.getElementById("refreshBtn");
const logoutBtn = document.getElementById("logoutBtn");
const publicLink = document.getElementById("publicLink");
const detailOverlay = document.getElementById("detailOverlay");
const detailTitle = document.getElementById("detailTitle");
const detailMeta = document.getElementById("detailMeta");
const detailNoteInput = document.getElementById("detailNoteInput");
const detailBodyInput = document.getElementById("detailBodyInput");
const detailAttachList = document.getElementById("detailAttachList");
const detailCloseBtn = document.getElementById("detailCloseBtn");
const detailSaveBtn = document.getElementById("detailSaveBtn");
const detailFileInput = document.getElementById("detailFileInput");

wireLogout(logoutBtn);

let lastMe = null;
let lastSummary = null;
let lastSessions = null;
/** @type {string | null} */
let detailSessionId = null;
let detailAttachments = [];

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
  renderSessions(sessionList, lastSessions, sessionCount, {
    editable: true,
    authed: true,
  });
  hydrateAuthedImages(sessionList);
}

async function hydrateAuthedImages(root) {
  if (!root) return;
  const buttons = root.querySelectorAll("button.session-attach-image.authed");
  for (const btn of buttons) {
    const sha = btn.getAttribute("data-sha");
    const name = btn.getAttribute("data-name") || "";
    const mime = btn.getAttribute("data-mime") || "image/png";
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
}

function closeDetail() {
  detailSessionId = null;
  detailAttachments = [];
  detailOverlay?.classList.add("hidden");
  detailOverlay?.setAttribute("aria-hidden", "true");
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
  detailOverlay?.classList.remove("hidden");
  detailOverlay?.setAttribute("aria-hidden", "false");
  await renderDetailAttachments();
}

async function saveDetail() {
  if (!detailSessionId) return;
  const current = (lastSessions || []).find((s) => s.id === detailSessionId);
  if (!current) return;
  const next = {
    ...current,
    note: (detailNoteInput?.value || "").trim() || t("common.unnamed"),
    details: detailBodyInput?.value || "",
    attachments: detailAttachments,
    updatedAt: new Date().toISOString(),
  };
  await api("/api/sync/push", {
    method: "POST",
    body: JSON.stringify({ sessions: [next] }),
  });
  lastSessions = (lastSessions || []).map((s) =>
    s.id === next.id ? next : s
  );
  paintDashboard();
  closeDetail();
}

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

detailCloseBtn?.addEventListener("click", () => closeDetail());
detailOverlay?.addEventListener("click", (event) => {
  if (event.target === detailOverlay) closeDetail();
});
detailSaveBtn?.addEventListener("click", () => {
  saveDetail().catch((err) => {
    alert(err.message || String(err));
  });
});
detailFileInput?.addEventListener("change", async () => {
  const files = [...(detailFileInput.files || [])];
  detailFileInput.value = "";
  for (const file of files) {
    try {
      if (file.size > 10 * 1024 * 1024) {
        throw new Error(t("api.attachment_too_large"));
      }
      const meta = await uploadAttachmentFile(file);
      if (!meta?.sha256) continue;
      if (detailAttachments.some((a) => a.sha256 === meta.sha256)) continue;
      detailAttachments.push(meta);
    } catch (err) {
      alert(err.message || String(err));
    }
  }
  await renderDetailAttachments();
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
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && detailSessionId) closeDetail();
});

window.addEventListener("ticknote:localechange", rerenderCached);

loadDashboard().catch((err) => {
  welcome.textContent = err.message;
});
