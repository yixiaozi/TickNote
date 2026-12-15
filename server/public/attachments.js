const logoutBtn = document.getElementById("logoutBtn");
const refreshBtn = document.getElementById("refreshBtn");
const attachSearch = document.getElementById("attachSearch");
const attachCount = document.getElementById("attachCount");
const attachStatus = document.getElementById("attachStatus");
const attachList = document.getElementById("attachList");

wireLogout(logoutBtn);

/** @type {Array<object>} */
let allAttachments = [];
let searchQuery = "";

function matchesQuery(item, query) {
  if (!query) return true;
  const hay = [
    item.name,
    item.mime,
    ...(item.sessions || []).map((s) => s.note),
  ]
    .map((v) => String(v || "").toLowerCase())
    .join("\n");
  return hay.includes(query);
}

async function renderList() {
  if (!attachList) return;
  const query = searchQuery.trim().toLowerCase();
  const list = allAttachments.filter((item) => matchesQuery(item, query));
  if (attachCount) {
    attachCount.textContent = t("attachments.count", {
      shown: list.length,
      n: allAttachments.length,
    });
  }
  if (!list.length) {
    attachList.innerHTML = `<div class="muted">${escapeHtml(
      allAttachments.length
        ? t("common.no_search_results")
        : t("attachments.empty")
    )}</div>`;
    return;
  }

  const parts = [];
  for (const item of list) {
    let thumb = `<div class="attach-index-thumb">${escapeHtml(
      (item.name || "file").slice(0, 4)
    )}</div>`;
    if (isImageAttachment(item)) {
      try {
        const blob = await fetchAttachmentBlob(item.sha256, item.name);
        const url = URL.createObjectURL(blob);
        thumb = `<div class="attach-index-thumb"><img src="${url}" alt="" loading="lazy" /></div>`;
      } catch {
        // keep placeholder
      }
    }
    const sessionsHtml = (item.sessions || [])
      .slice(0, 6)
      .map((s) => {
        const privateMark = s.isPrivate
          ? ` · ${escapeHtml(t("common.private_badge"))}`
          : "";
        return `<li>
          <a href="/app#session=${encodeURIComponent(s.id)}">${escapeHtml(
            localizeNote(s.note) || t("common.unnamed")
          )}</a>
          <span class="muted">${escapeHtml(formatClock(s.startedAt))}${privateMark}</span>
        </li>`;
      })
      .join("");
    const more =
      (item.sessions || []).length > 6
        ? `<li class="muted">+${(item.sessions || []).length - 6}</li>`
        : "";

    parts.push(`
      <article class="attach-index-item">
        ${thumb}
        <div class="attach-index-body">
          <div class="attach-index-name">${escapeHtml(item.name || "file")}</div>
          <div class="muted">
            ${escapeHtml(formatBytes(item.size))}
            ${item.mime ? ` · ${escapeHtml(item.mime)}` : ""}
            ${
              item.createdAt
                ? ` · ${escapeHtml(formatClock(item.createdAt))}`
                : ""
            }
          </div>
          <ul class="attach-index-sessions">${sessionsHtml}${more}</ul>
        </div>
        <div class="attach-index-actions">
          <button type="button" class="ghost" data-open-sha="${escapeHtml(
            item.sha256
          )}" data-name="${escapeHtml(item.name || "")}">${escapeHtml(
      t("app.detail_open_file")
    )}</button>
        </div>
      </article>`);
  }
  attachList.innerHTML = parts.join("");
}

async function loadAttachments() {
  const me = await requireAuthOrRedirect();
  if (!me) return;
  if (attachStatus) attachStatus.textContent = t("attachments.loading");
  try {
    const data = await api("/api/attachments");
    allAttachments = Array.isArray(data.attachments) ? data.attachments : [];
    if (attachStatus) attachStatus.textContent = "";
    await renderList();
  } catch (err) {
    if (attachStatus) attachStatus.textContent = err.message || String(err);
  }
}

attachSearch?.addEventListener("input", () => {
  searchQuery = attachSearch.value || "";
  renderList().catch(() => {});
});

refreshBtn?.addEventListener("click", () => {
  loadAttachments().catch((err) => {
    if (attachStatus) attachStatus.textContent = err.message || String(err);
  });
});

attachList?.addEventListener("click", async (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const openBtn = target.closest("[data-open-sha]");
  if (!(openBtn instanceof HTMLElement) || !openBtn.dataset.openSha) return;
  try {
    const blob = await fetchAttachmentBlob(
      openBtn.dataset.openSha,
      openBtn.dataset.name || ""
    );
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener");
  } catch (err) {
    alert(err.message || String(err));
  }
});

window.addEventListener("ticknote:localechange", () => {
  if (window.TickNoteI18n) window.TickNoteI18n.applyI18n();
  renderList().catch(() => {});
});

loadAttachments().catch((err) => {
  if (attachStatus) attachStatus.textContent = err.message || String(err);
});
