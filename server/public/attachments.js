const logoutBtn = document.getElementById("logoutBtn");
const refreshBtn = document.getElementById("refreshBtn");
const attachSearch = document.getElementById("attachSearch");
const attachCount = document.getElementById("attachCount");
const attachStatus = document.getElementById("attachStatus");
const attachList = document.getElementById("attachList");
const userChip = document.getElementById("userChip");
const filterTime = document.getElementById("filterTime");
const filterSize = document.getElementById("filterSize");
const filterType = document.getElementById("filterType");

wireLogout(logoutBtn);

/** @type {Array<object>} */
let allAttachments = [];
/** @type {object | null} */
let lastMe = null;
/** @type {string[]} */
let thumbUrls = [];
let searchQuery = "";
let filterState = {
  time: "all",
  size: "all",
  type: "all",
};

function revokeThumbs() {
  for (const url of thumbUrls) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      /* ignore */
    }
  }
  thumbUrls = [];
}

function attachmentWhen(item) {
  return item.createdAt || (item.sessions && item.sessions[0] && item.sessions[0].startedAt) || "";
}

function dayKeyLocal(iso) {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDayHeading(key) {
  if (!key) return t("attachments.unknown_day");
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const locale = window.TickNoteI18n ? window.TickNoteI18n.getLocale() : "en";
  try {
    return new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en", {
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "short",
    }).format(date);
  } catch {
    return key;
  }
}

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

function matchesTime(item) {
  const mode = filterState.time;
  if (mode === "all") return true;
  const when = attachmentWhen(item);
  const ms = when ? new Date(when).getTime() : NaN;
  if (!Number.isFinite(ms)) return mode === "all";
  const now = Date.now();
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  if (mode === "today") return ms >= startOfToday.getTime();
  if (mode === "7d") return ms >= now - 7 * 86400000;
  if (mode === "30d") return ms >= now - 30 * 86400000;
  return true;
}

function matchesSize(item) {
  const mode = filterState.size;
  if (mode === "all") return true;
  const size = Math.max(0, Number(item.size) || 0);
  if (mode === "small") return size < 100 * 1024;
  if (mode === "medium") return size >= 100 * 1024 && size < 1024 * 1024;
  if (mode === "large") return size >= 1024 * 1024;
  return true;
}

function attachmentKind(item) {
  if (isImageAttachment(item)) return "image";
  const mime = String(item.mime || "").toLowerCase();
  const name = String(item.name || "").toLowerCase();
  if (
    mime.includes("pdf") ||
    mime.includes("word") ||
    mime.includes("sheet") ||
    mime.includes("excel") ||
    mime.includes("presentation") ||
    mime.includes("text") ||
    mime.includes("csv") ||
    mime.includes("json") ||
    /\.(pdf|docx?|xlsx?|pptx?|txt|csv|md|json)$/i.test(name)
  ) {
    return "doc";
  }
  return "other";
}

function matchesType(item) {
  const mode = filterState.type;
  if (mode === "all") return true;
  return attachmentKind(item) === mode;
}

function filteredAttachments() {
  const query = searchQuery.trim().toLowerCase();
  return allAttachments
    .filter((item) => matchesQuery(item, query))
    .filter(matchesTime)
    .filter(matchesSize)
    .filter(matchesType)
    .slice()
    .sort((a, b) => {
      const ta = new Date(attachmentWhen(a) || 0).getTime();
      const tb = new Date(attachmentWhen(b) || 0).getTime();
      return tb - ta;
    });
}

function groupByDay(list) {
  /** @type {Map<string, object[]>} */
  const map = new Map();
  for (const item of list) {
    const key = dayKeyLocal(attachmentWhen(item)) || "unknown";
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  }
  return [...map.entries()];
}

function wireFilterGroup(root, key) {
  if (!root) return;
  root.querySelectorAll("button[data-value]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.value === filterState[key]);
  });
  if (root.dataset.bound) return;
  root.dataset.bound = "1";
  root.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-value]");
    if (!(btn instanceof HTMLElement) || !btn.dataset.value) return;
    filterState[key] = btn.dataset.value;
    root.querySelectorAll("button[data-value]").forEach((el) => {
      el.classList.toggle("is-active", el.dataset.value === filterState[key]);
    });
    renderList().catch(() => {});
  });
}

function syncFilterLabels() {
  wireFilterGroup(filterTime, "time");
  wireFilterGroup(filterSize, "size");
  wireFilterGroup(filterType, "type");
}

async function renderList() {
  if (!attachList) return;
  revokeThumbs();
  const list = filteredAttachments();
  if (attachCount) {
    attachCount.textContent = t("attachments.count", {
      shown: list.length,
      n: allAttachments.length,
    });
  }
  if (!list.length) {
    attachList.innerHTML = `<div class="muted attach-empty">${escapeHtml(
      allAttachments.length
        ? t("common.no_search_results")
        : t("attachments.empty")
    )}</div>`;
    return;
  }

  const groups = groupByDay(list);
  const parts = [];

  for (const [day, items] of groups) {
    const cards = [];
    for (const item of items) {
      const isImage = isImageAttachment(item);
      let thumb = `<div class="attach-index-thumb${
        isImage ? " is-image" : ""
      }"><span>${escapeHtml((item.name || "file").slice(0, 6))}</span></div>`;
      if (isImage) {
        try {
          const blob = await fetchAttachmentBlob(item.sha256, item.name);
          const url = URL.createObjectURL(blob);
          thumbUrls.push(url);
          thumb = `<div class="attach-index-thumb is-image"><img src="${url}" alt="" loading="lazy" /></div>`;
        } catch {
          /* keep placeholder */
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
      const when = attachmentWhen(item);

      cards.push(`
      <article class="attach-index-item${isImage ? " is-image" : ""}">
        ${thumb}
        <div class="attach-index-body">
          <div class="attach-index-name">${escapeHtml(item.name || "file")}</div>
          <div class="muted attach-index-meta">
            <span>${escapeHtml(formatBytes(item.size))}</span>
            ${item.mime ? `<span>${escapeHtml(item.mime)}</span>` : ""}
            ${
              when
                ? `<time datetime="${escapeHtml(when)}">${escapeHtml(
                    formatClock(when)
                  )}</time>`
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

    parts.push(`
      <section class="attach-day">
        <header class="attach-day-head">
          <span class="attach-day-dot" aria-hidden="true"></span>
          <h2 class="attach-day-title">${escapeHtml(formatDayHeading(day))}</h2>
          <span class="muted attach-day-count">${escapeHtml(
            t("attachments.day_count", { n: items.length })
          )}</span>
        </header>
        <div class="attach-day-items">${cards.join("")}</div>
      </section>`);
  }

  attachList.innerHTML = parts.join("");
}

function paintUserChip(me) {
  if (!userChip || !me) return;
  const name = me.displayName || me.username || "";
  const initial = String(name).trim().slice(0, 1).toUpperCase() || "?";
  userChip.href = "/settings";
  userChip.classList.remove("hidden");
  userChip.innerHTML = `
    <span class="user-chip-avatar" aria-hidden="true">${escapeHtml(initial)}</span>
    <span class="user-chip-meta">
      <strong>${escapeHtml(name)}</strong>
      <span>${escapeHtml(t("attachments.open_settings"))}</span>
    </span>`;
  userChip.setAttribute(
    "aria-label",
    t("attachments.user_settings_aria", { name })
  );
}

async function loadAttachments() {
  const me = await requireAuthOrRedirect();
  if (!me) return;
  lastMe = me;
  paintUserChip(me);
  if (attachStatus) attachStatus.textContent = t("attachments.loading");
  try {
    const data = await api("/api/attachments");
    allAttachments = Array.isArray(data.attachments) ? data.attachments : [];
    if (attachStatus) attachStatus.textContent = "";
    syncFilterLabels();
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
  if (lastMe) paintUserChip(lastMe);
  syncFilterLabels();
  renderList().catch(() => {});
});

syncFilterLabels();
loadAttachments().catch((err) => {
  if (attachStatus) attachStatus.textContent = err.message || String(err);
});
