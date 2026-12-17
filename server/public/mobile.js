(() => {
  const listEl = document.getElementById("sessionList");
  const emptyEl = document.getElementById("emptyState");
  const statusLine = document.getElementById("statusLine");
  const dayLabel = document.getElementById("dayLabel");
  const dayMeta = document.getElementById("dayMeta");
  const prevDay = document.getElementById("prevDay");
  const nextDay = document.getElementById("nextDay");
  const addBtn = document.getElementById("addBtn");
  const sheetOverlay = document.getElementById("sheetOverlay");
  const sheetTitle = document.getElementById("sheetTitle");
  const sheetClose = document.getElementById("sheetClose");
  const blockForm = document.getElementById("blockForm");
  const deleteBtn = document.getElementById("deleteBtn");
  const saveBtn = document.getElementById("saveBtn");
  const formStatus = document.getElementById("formStatus");
  const fNote = document.getElementById("fNote");
  const fDetails = document.getElementById("fDetails");
  const fStartDate = document.getElementById("fStartDate");
  const fStartTime = document.getElementById("fStartTime");
  const fEndDate = document.getElementById("fEndDate");
  const fEndTime = document.getElementById("fEndTime");
  const overnightHint = document.getElementById("overnightHint");
  const fMinutes = document.getElementById("fMinutes");
  const fMinutesDisplay = document.getElementById("fMinutesDisplay");
  const fPrivate = document.getElementById("fPrivate");
  const langBtn = document.getElementById("langBtn");
  const themeBtn = document.getElementById("themeBtn");
  const themeColor = document.getElementById("themeColor");

  let sessions = [];
  let activeDay = "";
  let editingId = null;
  let busy = false;

  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function dayKeyFromDate(d) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function dayKeyFromIso(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return dayKeyFromDate(d);
  }

  function parseDayKey(key) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ""));
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function shiftDay(key, delta) {
    const d = parseDayKey(key) || new Date();
    d.setDate(d.getDate() + delta);
    return dayKeyFromDate(d);
  }

  function toLocalDateParts(iso) {
    if (!iso) return { date: "", time: "" };
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return { date: "", time: "" };
    return {
      date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    };
  }

  function fromLocalDateParts(dateVal, timeVal) {
    if (!dateVal || !timeVal) return null;
    const d = new Date(`${dateVal}T${timeVal}`);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }

  function formatDayLabel(key) {
    const d = parseDayKey(key);
    if (!d) return key || "—";
    const locale = getLocale() === "zh" ? "zh-CN" : "en-US";
    return d.toLocaleDateString(locale, {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  }

  function formatClockShort(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function newId() {
    if (window.crypto?.randomUUID) return `m_${crypto.randomUUID()}`;
    return `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }

  function sessionsForDay(day) {
    return (sessions || [])
      .filter((s) => s && !s.deleted && dayKeyFromIso(s.startedAt || s.endedAt) === day)
      .sort((a, b) => {
        const ta = new Date(a.startedAt || 0).getTime();
        const tb = new Date(b.startedAt || 0).getTime();
        return ta - tb;
      });
  }

  function setStatus(msg) {
    if (statusLine) statusLine.textContent = msg || "";
  }

  function paintThemeChrome() {
    const dark =
      document.documentElement.dataset.theme === "dark" ||
      (!document.documentElement.dataset.theme &&
        window.matchMedia?.("(prefers-color-scheme: dark)").matches);
    if (themeColor) themeColor.setAttribute("content", dark ? "#121110" : "#f7f5f2");
  }

  function paintList() {
    const daySessions = sessionsForDay(activeDay);
    if (dayLabel) dayLabel.textContent = formatDayLabel(activeDay);
    if (dayMeta) {
      const mins = daySessions.reduce((sum, s) => sum + (Number(s.minutes) || 0), 0);
      dayMeta.textContent = t("mobile.day_meta", {
        n: daySessions.length,
        mins: Math.round(mins * 10) / 10,
      });
    }
    if (emptyEl) emptyEl.hidden = daySessions.length > 0;
    if (!listEl) return;
    listEl.innerHTML = daySessions
      .map((s) => {
        const note = escapeHtml(localizeNote(s.note));
        const details = String(s.details || "").trim();
        const badges = [];
        if (s.isPrivate) badges.push(`<span class="m-badge">${escapeHtml(t("mobile.private"))}</span>`);
        return `<button type="button" class="m-card" data-id="${escapeHtml(s.id)}">
          <div class="m-card-top">
            <p class="m-card-note">${note}</p>
            <span class="m-card-mins">${escapeHtml(formatDuration(s.minutes))}</span>
          </div>
          <p class="m-card-time">${escapeHtml(formatClockShort(s.startedAt))} → ${escapeHtml(
            formatClockShort(s.endedAt || s.startedAt)
          )}</p>
          ${
            details
              ? `<p class="m-card-details">${escapeHtml(details)}</p>`
              : ""
          }
          ${badges.length ? `<div class="m-card-badges">${badges.join("")}</div>` : ""}
        </button>`;
      })
      .join("");
  }

  function openSheet({ mode, session }) {
    editingId = mode === "edit" ? session.id : null;
    if (sheetTitle) {
      sheetTitle.textContent =
        mode === "edit" ? t("mobile.edit") : t("mobile.new");
    }
    if (deleteBtn) deleteBtn.hidden = mode !== "edit";
    if (formStatus) formStatus.textContent = "";

    const now = new Date();
    const endIso = session?.endedAt || now.toISOString();
    const startIso =
      session?.startedAt ||
      new Date(now.getTime() - 25 * 60000).toISOString();
    const startParts = toLocalDateParts(startIso);
    const endParts = toLocalDateParts(endIso);

    if (fNote) fNote.value = session?.note || "";
    if (fDetails) fDetails.value = session?.details || "";
    if (fStartDate) fStartDate.value = startParts.date;
    if (fStartTime) fStartTime.value = startParts.time;
    if (fEndDate) fEndDate.value = endParts.date;
    if (fEndTime) fEndTime.value = endParts.time;
    if (fPrivate) fPrivate.checked = Boolean(session?.isPrivate);
    // 时长只读：一律由起止时刻推算，避免与开始/结束矛盾（如截图里的 166）
    syncMinutesFromRange();

    sheetOverlay?.classList.remove("hidden");
    sheetOverlay?.setAttribute("aria-hidden", "false");
    document.body.classList.add("sheet-open");
    document.body.style.overflow = "hidden";
    window.requestAnimationFrame(() => {
      fNote?.focus();
      fNote?.scrollIntoView?.({ block: "center", behavior: "smooth" });
    });
  }

  function closeSheet() {
    sheetOverlay?.classList.add("hidden");
    sheetOverlay?.setAttribute("aria-hidden", "true");
    document.body.classList.remove("sheet-open");
    document.body.style.overflow = "";
    editingId = null;
    if (formStatus) formStatus.textContent = "";
  }

  /** Keep hidden dates in sync: same day by default; if end clock is earlier, roll to next day. */
  function syncHiddenDatesFromTimes() {
    if (!fStartDate || !fEndDate || !fStartTime || !fEndTime) return;
    if (!fStartDate.value) {
      fStartDate.value = activeDay || dayKeyFromDate(new Date());
    }
    const startTime = fStartTime.value;
    const endTime = fEndTime.value;
    if (!startTime || !endTime) {
      if (!fEndDate.value) fEndDate.value = fStartDate.value;
      paintOvernightHint();
      return;
    }
    fEndDate.value =
      endTime < startTime ? shiftDay(fStartDate.value, 1) : fStartDate.value;
    paintOvernightHint();
  }

  function paintOvernightHint() {
    if (!overnightHint) return;
    const cross =
      fStartDate?.value &&
      fEndDate?.value &&
      fStartDate.value !== fEndDate.value;
    if (!cross) {
      overnightHint.hidden = true;
      overnightHint.textContent = "";
      return;
    }
    overnightHint.hidden = false;
    overnightHint.textContent = t("mobile.overnight_hint");
  }

  function computedMinutes() {
    syncHiddenDatesFromTimes();
    const started = fromLocalDateParts(fStartDate?.value, fStartTime?.value);
    const ended = fromLocalDateParts(fEndDate?.value, fEndTime?.value);
    if (!started || !ended) return null;
    const mins =
      Math.round(((Date.parse(ended) - Date.parse(started)) / 60000) * 10) / 10;
    return Number.isFinite(mins) && mins >= 0 ? mins : null;
  }

  function syncMinutesFromRange() {
    const mins = computedMinutes();
    if (mins == null) {
      if (fMinutes) fMinutes.value = "";
      if (fMinutesDisplay) fMinutesDisplay.textContent = "—";
      return;
    }
    if (fMinutes) fMinutes.value = String(mins);
    if (fMinutesDisplay) {
      fMinutesDisplay.textContent = formatDuration(mins);
    }
  }

  function buildPayload(existing) {
    syncHiddenDatesFromTimes();
    const startedAt = fromLocalDateParts(fStartDate?.value, fStartTime?.value);
    const endedAt = fromLocalDateParts(fEndDate?.value, fEndTime?.value);
    if (!startedAt || !endedAt) throw new Error(t("mobile.invalid_time"));
    if (Date.parse(endedAt) < Date.parse(startedAt)) {
      throw new Error(t("mobile.invalid_range"));
    }
    const minutes = Math.max(
      0,
      Math.round(((Date.parse(endedAt) - Date.parse(startedAt)) / 60000) * 10) / 10
    );
    if (fMinutes) fMinutes.value = String(minutes);
    if (fMinutesDisplay) fMinutesDisplay.textContent = formatDuration(minutes);
    const note = (fNote?.value || "").trim() || t("common.unnamed");
    return {
      ...(existing || {}),
      id: existing?.id || newId(),
      note,
      details: fDetails?.value || "",
      tags: Array.isArray(existing?.tags) ? existing.tags : [],
      attachments: Array.isArray(existing?.attachments) ? existing.attachments : [],
      rounds: existing?.rounds != null ? existing.rounds : minutes > 0 ? 1 : 0,
      minutes,
      device: existing?.device || "Mobile Web",
      startedAt,
      endedAt,
      updatedAt: new Date().toISOString(),
      deleted: false,
      isPrivate: Boolean(fPrivate?.checked),
    };
  }

  async function saveBlock(event) {
    event?.preventDefault?.();
    if (busy) return;
    busy = true;
    if (saveBtn) saveBtn.disabled = true;
    if (formStatus) formStatus.textContent = t("mobile.saving");
    try {
      const existing = editingId
        ? sessions.find((s) => s.id === editingId)
        : null;
      const next = buildPayload(existing);
      await api("/api/sync/push", {
        method: "POST",
        body: JSON.stringify({ sessions: [next] }),
      });
      if (existing) {
        sessions = sessions.map((s) => (s.id === next.id ? next : s));
      } else {
        sessions = [...sessions, next];
      }
      activeDay = dayKeyFromIso(next.startedAt) || activeDay;
      paintList();
      if (formStatus) formStatus.textContent = t("mobile.saved");
      closeSheet();
      setStatus(t("mobile.saved"));
    } catch (err) {
      if (formStatus) formStatus.textContent = err.message || String(err);
    } finally {
      busy = false;
      if (saveBtn) saveBtn.disabled = false;
    }
  }

  async function deleteBlock() {
    if (!editingId || busy) return;
    if (!window.confirm(t("mobile.delete_confirm"))) return;
    const current = sessions.find((s) => s.id === editingId);
    if (!current) return;
    busy = true;
    if (deleteBtn) deleteBtn.disabled = true;
    if (saveBtn) saveBtn.disabled = true;
    if (formStatus) formStatus.textContent = t("mobile.deleting");
    try {
      const stamp = new Date().toISOString();
      const tombstone = {
        id: current.id,
        note: current.note || "",
        details: "",
        attachments: [],
        tags: Array.isArray(current.tags) ? current.tags : [],
        rounds: 0,
        minutes: 0,
        device: current.device || "Mobile Web",
        startedAt: current.startedAt || null,
        endedAt: current.endedAt || null,
        updatedAt: stamp,
        deleted: true,
        isPrivate: Boolean(current.isPrivate),
      };
      await api("/api/sync/push", {
        method: "POST",
        body: JSON.stringify({ sessions: [tombstone] }),
      });
      sessions = sessions.filter((s) => s.id !== tombstone.id);
      paintList();
      closeSheet();
      setStatus(t("mobile.deleted"));
    } catch (err) {
      if (formStatus) formStatus.textContent = err.message || String(err);
    } finally {
      busy = false;
      if (deleteBtn) deleteBtn.disabled = false;
      if (saveBtn) saveBtn.disabled = false;
    }
  }

  async function loadSessions() {
    setStatus(t("mobile.loading"));
    const data = await api("/api/sessions");
    sessions = Array.isArray(data.sessions)
      ? data.sessions.filter((s) => s && !s.deleted)
      : [];
    if (!activeDay) activeDay = dayKeyFromDate(new Date());
    paintList();
    setStatus("");
  }

  function applyI18nChrome() {
    if (window.TickNoteI18n) window.TickNoteI18n.applyI18n();
    if (langBtn) {
      langBtn.textContent = getLocale() === "zh" ? "EN" : "中文";
    }
    paintList();
  }

  async function boot() {
    if (!getToken()) {
      location.href = `/login?next=${encodeURIComponent("/m")}`;
      return;
    }
    try {
      await api("/api/me");
    } catch {
      setToken("");
      location.href = `/login?next=${encodeURIComponent("/m")}`;
      return;
    }

    applyI18nChrome();
    paintThemeChrome();
    activeDay = dayKeyFromDate(new Date());
    await loadSessions();
  }

  listEl?.addEventListener("click", (event) => {
    const btn = event.target.closest?.("[data-id]");
    if (!btn) return;
    const session = sessions.find((s) => s.id === btn.dataset.id);
    if (!session) return;
    openSheet({ mode: "edit", session });
  });

  addBtn?.addEventListener("click", () => {
    const start = parseDayKey(activeDay) || new Date();
    const now = new Date();
    start.setHours(now.getHours(), now.getMinutes(), 0, 0);
    const ended = new Date(start.getTime() + 25 * 60000);
    openSheet({
      mode: "new",
      session: {
        startedAt: start.toISOString(),
        endedAt: ended.toISOString(),
        minutes: 25,
        note: "",
        details: "",
        isPrivate: false,
      },
    });
  });

  prevDay?.addEventListener("click", () => {
    activeDay = shiftDay(activeDay, -1);
    paintList();
  });
  nextDay?.addEventListener("click", () => {
    activeDay = shiftDay(activeDay, 1);
    paintList();
  });
  dayLabel?.addEventListener("click", () => {
    activeDay = dayKeyFromDate(new Date());
    paintList();
  });

  sheetClose?.addEventListener("click", () => closeSheet());
  sheetOverlay?.addEventListener("click", (event) => {
    if (event.target === sheetOverlay) closeSheet();
  });
  blockForm?.addEventListener("submit", (event) => {
    saveBlock(event).catch(() => {});
  });
  deleteBtn?.addEventListener("click", () => {
    deleteBlock().catch(() => {});
  });
  [fStartTime, fEndTime].forEach((el) => {
    el?.addEventListener("change", syncMinutesFromRange);
    el?.addEventListener("input", syncMinutesFromRange);
  });

  // Keep focused fields visible above the iOS keyboard inside the sheet.
  ["focusin"].forEach((evt) => {
    blockForm?.addEventListener(evt, (event) => {
      const el = event.target;
      if (!(el instanceof HTMLElement)) return;
      if (!["INPUT", "TEXTAREA"].includes(el.tagName)) return;
      window.setTimeout(() => {
        el.scrollIntoView({ block: "center", behavior: "smooth" });
      }, 250);
    });
  });

  langBtn?.addEventListener("click", () => {
    const next = getLocale() === "zh" ? "en" : "zh";
    if (window.TickNoteI18n?.setLocale) window.TickNoteI18n.setLocale(next);
    else {
      try {
        localStorage.setItem("ticknote_locale", next);
      } catch {
        /* ignore */
      }
    }
    document.documentElement.lang = next === "zh" ? "zh-CN" : "en";
    applyI18nChrome();
  });

  themeBtn?.addEventListener("click", () => {
    const cur = document.documentElement.dataset.theme;
    const dark =
      cur === "dark" ||
      (!cur && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("tn_public_theme", next);
    } catch {
      /* ignore */
    }
    paintThemeChrome();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !sheetOverlay?.classList.contains("hidden")) {
      closeSheet();
    }
  });

  window.addEventListener("ticknote:localechange", applyI18nChrome);

  boot().catch((err) => {
    setStatus(err.message || String(err));
  });
})();
