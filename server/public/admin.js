const logoutBtn = document.getElementById("logoutBtn");
const refreshBtn = document.getElementById("refreshBtn");
const adminOverview = document.getElementById("adminOverview");
const adminUserList = document.getElementById("adminUserList");
const adminUserCount = document.getElementById("adminUserCount");
const adminStatus = document.getElementById("adminStatus");
const adminUserForm = document.getElementById("adminUserForm");
const adminDetailEmpty = document.getElementById("adminDetailEmpty");
const adminDetailHeading = document.getElementById("adminDetailHeading");
const adminUsername = document.getElementById("adminUsername");
const adminDisplayName = document.getElementById("adminDisplayName");
const adminPassword = document.getElementById("adminPassword");
const adminBio = document.getElementById("adminBio");
const adminIsPublic = document.getElementById("adminIsPublic");
const adminDeleteBtn = document.getElementById("adminDeleteBtn");
const adminFormStatus = document.getElementById("adminFormStatus");
const adminSessionBlock = document.getElementById("adminSessionBlock");
const adminSessionTitle = document.getElementById("adminSessionTitle");
const adminSessionList = document.getElementById("adminSessionList");

wireLogout(logoutBtn);

/** @type {object|null} */
let selectedUser = null;
/** @type {object[]} */
let usersCache = [];

function setStatus(msg) {
  if (adminStatus) adminStatus.textContent = msg || "";
}

function paintOverview(data) {
  if (!adminOverview || !data) return;
  const cards = [
    [t("admin.overview_users"), data.users],
    [t("admin.overview_sessions"), data.sessions],
    [t("admin.overview_minutes"), data.totalMinutes],
    [t("admin.overview_public"), data.publicUsers],
  ];
  adminOverview.innerHTML = cards
    .map(
      ([label, value]) =>
        `<article class="card insight-card"><div class="label">${escapeHtml(
          label
        )}</div><div class="value">${escapeHtml(String(value ?? "—"))}</div></article>`
    )
    .join("");
}

function paintUserList() {
  if (!adminUserList) return;
  if (adminUserCount) {
    adminUserCount.textContent = String(usersCache.length);
  }
  if (!usersCache.length) {
    adminUserList.innerHTML = `<p class="muted">—</p>`;
    return;
  }
  adminUserList.innerHTML = `
    <div class="admin-user-table-head">
      <span>${escapeHtml(t("admin.col_user"))}</span>
      <span>${escapeHtml(t("admin.col_sessions"))}</span>
      <span>${escapeHtml(t("admin.col_minutes"))}</span>
      <span>${escapeHtml(t("admin.col_public"))}</span>
      <span></span>
    </div>
    ${usersCache
      .map((u) => {
        const active =
          selectedUser && selectedUser.id === u.id ? " is-active" : "";
        const badge = u.isAdmin
          ? `<span class="admin-badge">${escapeHtml(t("admin.badge_admin"))}</span>`
          : "";
        return `<button type="button" class="admin-user-row${active}" data-user-id="${
          u.id
        }">
          <span class="admin-user-name">
            <strong>${escapeHtml(u.displayName || u.username)}</strong>
            <span class="muted">@${escapeHtml(u.username)}</span>
            ${badge}
          </span>
          <span>${escapeHtml(String(u.sessionCount ?? 0))}</span>
          <span>${escapeHtml(String(u.totalMinutes ?? 0))}</span>
          <span>${escapeHtml(u.isPublic ? t("admin.yes") : t("admin.no"))}</span>
          <span class="admin-open">${escapeHtml(t("admin.open"))}</span>
        </button>`;
      })
      .join("")}`;
}

function paintSessions(sessions) {
  if (!adminSessionBlock || !adminSessionList || !adminSessionTitle) return;
  adminSessionBlock.classList.remove("hidden");
  adminSessionTitle.textContent = t("admin.sessions_title", {
    n: sessions.length,
  });
  if (!sessions.length) {
    adminSessionList.innerHTML = `<p class="muted">${escapeHtml(
      t("admin.empty_sessions")
    )}</p>`;
    return;
  }
  adminSessionList.innerHTML = sessions
    .slice(0, 100)
    .map((s) => {
      const note = localizeNote(s.note) || t("common.unnamed");
      return `<article class="admin-session-item">
        <div class="admin-session-meta muted">
          ${escapeHtml(formatClock(s.startedAt))}
          · ${escapeHtml(formatDuration(s.minutes))}
          ${s.isPrivate ? ` · ${escapeHtml(t("common.private_badge"))}` : ""}
        </div>
        <div class="admin-session-note">${escapeHtml(note)}</div>
        <div class="muted">${escapeHtml(s.device || "")}</div>
        ${
          s.details
            ? `<pre class="admin-session-details">${escapeHtml(s.details)}</pre>`
            : ""
        }
      </article>`;
    })
    .join("");
}

function fillForm(user) {
  selectedUser = user;
  if (adminDetailEmpty) adminDetailEmpty.classList.add("hidden");
  adminUserForm?.classList.remove("hidden");
  if (adminDetailHeading) {
    adminDetailHeading.textContent = `${user.displayName || user.username}`;
  }
  if (adminUsername) {
    adminUsername.value = user.username || "";
    adminUsername.readOnly = Boolean(user.isAdmin);
  }
  if (adminDisplayName) adminDisplayName.value = user.displayName || "";
  if (adminPassword) adminPassword.value = "";
  if (adminBio) adminBio.value = user.bio || "";
  if (adminIsPublic) adminIsPublic.checked = Boolean(user.isPublic);
  if (adminDeleteBtn) {
    adminDeleteBtn.disabled = Boolean(user.isAdmin);
    adminDeleteBtn.classList.toggle("hidden", Boolean(user.isAdmin));
  }
  if (adminFormStatus) adminFormStatus.textContent = "";
  paintUserList();
}

async function openUser(id) {
  setStatus(t("attachments.loading") || "…");
  try {
    const data = await api(`/api/admin/users/${id}`);
    fillForm(data.user);
    paintSessions(data.sessions || []);
    setStatus("");
  } catch (err) {
    setStatus(err.message || String(err));
  }
}

async function loadAdmin() {
  const me = await requireAuthOrRedirect();
  if (!me) return;
  if (!me.isAdmin) {
    setStatus(t("admin.forbidden"));
    location.href = "/app";
    return;
  }
  await syncAuthChrome({ me });
  setStatus("");
  try {
    const [overview, usersPayload] = await Promise.all([
      api("/api/admin/overview"),
      api("/api/admin/users"),
    ]);
    paintOverview(overview);
    usersCache = usersPayload.users || [];
    paintUserList();
    if (selectedUser) {
      const still = usersCache.find((u) => u.id === selectedUser.id);
      if (still) await openUser(still.id);
      else {
        selectedUser = null;
        adminUserForm?.classList.add("hidden");
        adminSessionBlock?.classList.add("hidden");
        adminDetailEmpty?.classList.remove("hidden");
      }
    }
  } catch (err) {
    setStatus(err.message || String(err));
  }
}

adminUserList?.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-user-id]");
  if (!(btn instanceof HTMLElement) || !btn.dataset.userId) return;
  openUser(Number(btn.dataset.userId)).catch((err) => {
    setStatus(err.message || String(err));
  });
});

adminUserForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!selectedUser) return;
  if (adminFormStatus) adminFormStatus.textContent = "";
  try {
    const body = {
      username: adminUsername?.value.trim(),
      displayName: adminDisplayName?.value.trim(),
      bio: adminBio?.value || "",
      isPublic: Boolean(adminIsPublic?.checked),
    };
    const pwd = adminPassword?.value || "";
    if (pwd) body.password = pwd;
    const data = await api(`/api/admin/users/${selectedUser.id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
    if (adminFormStatus) adminFormStatus.textContent = t("admin.saved");
    if (adminPassword) adminPassword.value = "";
    await loadAdmin();
    if (data.user) await openUser(data.user.id);
  } catch (err) {
    if (adminFormStatus) adminFormStatus.textContent = err.message || String(err);
  }
});

adminDeleteBtn?.addEventListener("click", async () => {
  if (!selectedUser || selectedUser.isAdmin) return;
  if (!window.confirm(t("admin.delete_confirm"))) return;
  try {
    await api(`/api/admin/users/${selectedUser.id}`, { method: "DELETE" });
    selectedUser = null;
    adminUserForm?.classList.add("hidden");
    adminSessionBlock?.classList.add("hidden");
    adminDetailEmpty?.classList.remove("hidden");
    await loadAdmin();
  } catch (err) {
    if (adminFormStatus) adminFormStatus.textContent = err.message || String(err);
  }
});

refreshBtn?.addEventListener("click", () => {
  loadAdmin().catch((err) => setStatus(err.message || String(err)));
});

window.addEventListener("ticknote:localechange", () => {
  if (window.TickNoteI18n) window.TickNoteI18n.applyI18n();
  loadAdmin().catch(() => {});
});

loadAdmin().catch((err) => setStatus(err.message || String(err)));
