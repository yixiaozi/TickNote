const form = document.getElementById("settingsForm");
const usernameEl = document.getElementById("username");
const displayNameEl = document.getElementById("displayName");
const bioEl = document.getElementById("bio");
const isPublicEl = document.getElementById("isPublic");
const publicTitleEl = document.getElementById("publicTitle");
const showPublicDevicesEl = document.getElementById("showPublicDevices");
const sensitiveWordsEl = document.getElementById("sensitiveWords");
const publicUrlEl = document.getElementById("publicUrl");
const saveError = document.getElementById("saveError");
const saveOk = document.getElementById("saveOk");
const logoutBtn = document.getElementById("logoutBtn");
const mcpEndpoint = document.getElementById("mcpEndpoint");
const mcpStatus = document.getElementById("mcpStatus");
const mcpConfig = document.getElementById("mcpConfig");
const mcpTokenOnce = document.getElementById("mcpTokenOnce");
const rotateMcpBtn = document.getElementById("rotateMcpBtn");
const revokeMcpBtn = document.getElementById("revokeMcpBtn");
const copyMcpBtn = document.getElementById("copyMcpBtn");
const tabButtons = [...document.querySelectorAll(".settings-tab[data-tab]")];
const tabPanels = [...document.querySelectorAll(".settings-panel[data-panel]")];
const avatarPreview = document.getElementById("avatarPreview");
const avatarInitial = document.getElementById("avatarInitial");
const avatarImage = document.getElementById("avatarImage");
const avatarInput = document.getElementById("avatarInput");
const avatarClearBtn = document.getElementById("avatarClearBtn");
const avatarStatus = document.getElementById("avatarStatus");
const avatarLinkEl = document.getElementById("avatarLink");

wireLogout(logoutBtn);

let latestMcpToken = "";
let lastUser = null;
let lastTokenOnceKey = "";

const VALID_TABS = new Set(["profile", "public", "tags", "mcp", "language"]);
const Tags = window.TickNoteTags || {};
const tagsManagerList = document.getElementById("tagsManagerList");
const tagsNewName = document.getElementById("tagsNewName");
const tagsAddBtn = document.getElementById("tagsAddBtn");
const tagsSaveStatus = document.getElementById("tagsSaveStatus");
/** @type {object[]} */
let tagsCatalogCache = [];

function catalogPathMap(nodes) {
  const byId = new Map((nodes || []).map((n) => [n.id, n]));
  function pathOf(node, guard = new Set()) {
    if (!node || guard.has(node.id)) return "";
    guard.add(node.id);
    if (!node.parentId) return node.name;
    const parent = byId.get(node.parentId);
    const pp = parent ? pathOf(parent, guard) : "";
    return pp ? `${pp}/${node.name}` : node.name;
  }
  const map = new Map();
  for (const n of nodes || []) map.set(n.id, pathOf(n));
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
      t("settings.tags_empty")
    )}</div>`;
    return;
  }
  const options = [
    `<option value="">${escapeHtml(t("settings.tags_no_parent"))}</option>`,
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
      return `<div class="tags-manager-row" style="padding-left:${
        4 + depth * 14
      }px">
        <input class="tags-manager-name" data-id="${escapeHtml(
          n.id
        )}" value="${escapeHtml(n.name)}" maxlength="40" />
        <select class="tags-manager-parent" data-id="${escapeHtml(n.id)}">
          ${options}
        </select>
        <button type="button" class="ghost" data-delete-tag="${escapeHtml(
          n.id
        )}">${escapeHtml(t("settings.tags_delete"))}</button>
      </div>`;
    })
    .join("");
  tagsManagerList.querySelectorAll(".tags-manager-parent").forEach((sel) => {
    const id = sel.getAttribute("data-id");
    const node = nodes.find((n) => n.id === id);
    if (!node) return;
    sel.value = node.parentId || "";
    [...sel.options].forEach((opt) => {
      if (opt.value === id) opt.disabled = true;
    });
  });
}

async function loadTagsCatalog() {
  const data = await api("/api/tags/catalog");
  tagsCatalogCache = Tags.normalizeCatalog
    ? Tags.normalizeCatalog(data.catalog)
    : data.catalog || [];
  renderTagsManager();
}

async function saveTagsCatalog(next) {
  if (tagsSaveStatus) tagsSaveStatus.textContent = t("settings.tags_saving");
  const data = await api("/api/tags/catalog", {
    method: "PUT",
    body: JSON.stringify({ catalog: next }),
  });
  tagsCatalogCache = Tags.normalizeCatalog
    ? Tags.normalizeCatalog(data.catalog)
    : data.catalog || [];
  renderTagsManager();
  if (tagsSaveStatus) {
    tagsSaveStatus.textContent = t("settings.tags_saved", {
      n: data.sessionsUpdated || 0,
    });
  }
}

function mcpSnippet(token) {
  const url = `${location.origin}/mcp`;
  const auth = token || t("settings.mcp_token_placeholder");
  return `{
  "mcpServers": {
    "ticknote-timeline": {
      "url": "${url}",
      "headers": {
        "Authorization": "Bearer ${auth}"
      }
    }
  }
}`;
}

function activateTab(tabId, { pushHash = true } = {}) {
  const next = VALID_TABS.has(tabId) ? tabId : "profile";
  for (const btn of tabButtons) {
    const on = btn.dataset.tab === next;
    btn.classList.toggle("is-active", on);
    btn.setAttribute("aria-selected", on ? "true" : "false");
  }
  for (const panel of tabPanels) {
    const on = panel.dataset.panel === next;
    panel.classList.toggle("is-active", on);
    if (on) panel.removeAttribute("hidden");
    else panel.setAttribute("hidden", "");
  }
  if (pushHash) {
    const hash = `#${next}`;
    if (location.hash !== hash) {
      history.replaceState(null, "", hash);
    }
  }
}

function tabFromHash() {
  const raw = String(location.hash || "")
    .replace(/^#/, "")
    .trim()
    .toLowerCase();
  return VALID_TABS.has(raw) ? raw : "profile";
}

let avatarObjectUrl = "";

function revokeAvatarObjectUrl() {
  if (avatarObjectUrl) {
    URL.revokeObjectURL(avatarObjectUrl);
    avatarObjectUrl = "";
  }
}

async function fillAvatar(user) {
  const name = user.displayName || user.username || "";
  const initial = String(name).trim().slice(0, 1).toUpperCase() || "?";
  if (avatarInitial) avatarInitial.textContent = initial;
  if (!avatarImage || !avatarPreview) return;
  revokeAvatarObjectUrl();
  if (user.hasAvatar || user.avatarUrl) {
    try {
      const token = getToken();
      const res = await fetch(`/api/settings/avatar?t=${Date.now()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("avatar_missing");
      const blob = await res.blob();
      avatarObjectUrl = URL.createObjectURL(blob);
      avatarImage.src = avatarObjectUrl;
      avatarImage.hidden = false;
      if (avatarInitial) avatarInitial.hidden = true;
      avatarPreview.classList.add("has-image");
      if (avatarClearBtn) avatarClearBtn.hidden = false;
      return;
    } catch {
      /* fall through to initial */
    }
  }
  avatarImage.removeAttribute("src");
  avatarImage.hidden = true;
  if (avatarInitial) avatarInitial.hidden = false;
  avatarPreview.classList.remove("has-image");
  if (avatarClearBtn) avatarClearBtn.hidden = !(user.hasAvatar || user.avatarUrl);
}

async function uploadAvatarFile(file) {
  const locale = getLocale();
  const headers = {
    "X-TickNote-Locale": locale,
    "Accept-Language": locale === "zh" ? "zh-CN,zh;q=0.9,en;q=0.8" : "en",
    "Content-Type": file.type || "application/octet-stream",
    "X-File-Name": encodeURIComponent(file.name || "avatar"),
    "X-File-Mime": file.type || "image/png",
  };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch("/api/settings/avatar", {
    method: "POST",
    headers,
    body: file,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      data.error || t("api.request_failed", { status: res.status })
    );
  }
  return data.user;
}

function fillForm(user) {
  lastUser = user;
  usernameEl.value = user.username || "";
  displayNameEl.value = user.displayName || user.username || "";
  bioEl.value = user.bio || "";
  isPublicEl.checked = Boolean(user.isPublic);
  publicTitleEl.value = user.publicTitle || "";
  if (showPublicDevicesEl) {
    showPublicDevicesEl.checked = user.showPublicDevices !== false;
  }
  if (sensitiveWordsEl) {
    const words = Array.isArray(user.sensitiveWords) ? user.sensitiveWords : [];
    sensitiveWordsEl.value = words.join("\n");
  }
  void fillAvatar(user);
  if (avatarLinkEl) avatarLinkEl.value = user.avatarLink || "";
  const url = `${location.origin}${user.publicUrl}`;
  publicUrlEl.href = user.publicUrl;
  publicUrlEl.textContent = url;
  mcpEndpoint.textContent = `${location.origin}/mcp`;
  mcpStatus.textContent = user.hasMcpToken
    ? t("settings.mcp_enabled")
    : t("settings.mcp_none");
  mcpConfig.textContent = mcpSnippet(
    latestMcpToken || (user.hasMcpToken ? undefined : "")
  );
  if (lastTokenOnceKey === "token" && latestMcpToken) {
    mcpTokenOnce.textContent = t("settings.mcp_token_once", {
      token: latestMcpToken,
    });
  } else if (lastTokenOnceKey === "copied") {
    mcpTokenOnce.textContent = t("settings.mcp_copied");
  }
}

async function bootstrap() {
  const me = await requireAuthOrRedirect();
  if (!me) return;
  if (typeof syncAuthChrome === "function") {
    await syncAuthChrome({ me });
  }
  fillForm(me);
  activateTab(tabFromHash(), { pushHash: false });
  try {
    await loadTagsCatalog();
  } catch (err) {
    if (tagsSaveStatus) tagsSaveStatus.textContent = err.message || String(err);
  }
}

tagsAddBtn?.addEventListener("click", async () => {
  const name = Tags.normalizeTagSegment
    ? Tags.normalizeTagSegment(tagsNewName?.value)
    : String(tagsNewName?.value || "").trim();
  if (!name) return;
  const id = Tags.newTagId ? Tags.newTagId() : `t_${Date.now()}`;
  if (tagsNewName) tagsNewName.value = "";
  try {
    await saveTagsCatalog([...tagsCatalogCache, { id, name, parentId: null }]);
  } catch (err) {
    if (tagsSaveStatus) tagsSaveStatus.textContent = err.message || String(err);
  }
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
  try {
    await saveTagsCatalog(next);
  } catch (err) {
    if (tagsSaveStatus) tagsSaveStatus.textContent = err.message || String(err);
  }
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
  try {
    await saveTagsCatalog(next);
  } catch (err) {
    if (tagsSaveStatus) tagsSaveStatus.textContent = err.message || String(err);
  }
});

avatarInput?.addEventListener("change", async () => {
  const file = avatarInput.files && avatarInput.files[0];
  avatarInput.value = "";
  if (!file) return;
  if (avatarStatus) avatarStatus.textContent = "";
  try {
    const user = await uploadAvatarFile(file);
    fillForm(user);
    if (avatarStatus) avatarStatus.textContent = t("settings.avatar_updated");
    if (typeof syncAuthChrome === "function") {
      await syncAuthChrome({ me: user });
    }
  } catch (err) {
    if (avatarStatus) avatarStatus.textContent = err.message || String(err);
  }
});

avatarClearBtn?.addEventListener("click", async () => {
  if (avatarStatus) avatarStatus.textContent = "";
  try {
    const data = await api("/api/settings/avatar", { method: "DELETE" });
    fillForm(data.user || data);
    if (avatarStatus) avatarStatus.textContent = t("settings.avatar_removed");
    if (typeof syncAuthChrome === "function") {
      await syncAuthChrome({ me: data.user || data });
    }
  } catch (err) {
    if (avatarStatus) avatarStatus.textContent = err.message || String(err);
  }
});

for (const btn of tabButtons) {
  btn.addEventListener("click", () => activateTab(btn.dataset.tab));
}

window.addEventListener("hashchange", () => {
  activateTab(tabFromHash(), { pushHash: false });
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  saveError.classList.add("hidden");
  saveOk.classList.add("hidden");
  try {
    const user = await api("/api/settings", {
      method: "PUT",
      body: JSON.stringify({
        displayName: displayNameEl.value.trim(),
        bio: bioEl.value.trim(),
        isPublic: isPublicEl.checked,
        publicTitle: publicTitleEl.value.trim(),
        avatarLink: avatarLinkEl ? avatarLinkEl.value.trim() : "",
        showPublicDevices: showPublicDevicesEl
          ? showPublicDevicesEl.checked
          : true,
        sensitiveWords: (sensitiveWordsEl?.value || "")
          .split(/[\n,，]/g)
          .map((w) => w.trim())
          .filter(Boolean),
      }),
    });
    fillForm(user);
    saveOk.classList.remove("hidden");
  } catch (err) {
    saveError.textContent = err.message;
    saveError.classList.remove("hidden");
  }
});

rotateMcpBtn.addEventListener("click", async () => {
  saveError.classList.add("hidden");
  try {
    const data = await api("/api/mcp/token", {
      method: "POST",
      body: JSON.stringify({ action: "rotate" }),
    });
    latestMcpToken = data.token || "";
    lastTokenOnceKey = "token";
    mcpTokenOnce.textContent = t("settings.mcp_token_once", {
      token: latestMcpToken,
    });
    mcpTokenOnce.classList.remove("hidden");
    fillForm({
      ...(await api("/api/settings")),
      hasMcpToken: true,
    });
  } catch (err) {
    saveError.textContent = err.message;
    saveError.classList.remove("hidden");
  }
});

revokeMcpBtn.addEventListener("click", async () => {
  saveError.classList.add("hidden");
  try {
    await api("/api/mcp/token", {
      method: "POST",
      body: JSON.stringify({ action: "revoke" }),
    });
    latestMcpToken = "";
    lastTokenOnceKey = "";
    mcpTokenOnce.classList.add("hidden");
    fillForm(await api("/api/settings"));
  } catch (err) {
    saveError.textContent = err.message;
    saveError.classList.remove("hidden");
  }
});

copyMcpBtn.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(mcpConfig.textContent || "");
    lastTokenOnceKey = "copied";
    mcpTokenOnce.textContent = t("settings.mcp_copied");
    mcpTokenOnce.classList.remove("hidden");
  } catch {
    saveError.textContent = t("settings.mcp_copy_failed");
    saveError.classList.remove("hidden");
  }
});

window.addEventListener("ticknote:localechange", () => {
  if (window.TickNoteI18n) window.TickNoteI18n.applyI18n();
  if (lastUser) fillForm(lastUser);
});

bootstrap();
