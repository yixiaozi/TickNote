const logoutBtn = document.getElementById("logoutBtn");
const refreshBtn = document.getElementById("refreshBtn");
const publicLink = document.getElementById("publicLink");
const presetSwitch = document.getElementById("presetSwitch");
const fromDate = document.getElementById("fromDate");
const toDate = document.getElementById("toDate");
const deviceFilter = document.getElementById("deviceFilter");
const tagFilter = document.getElementById("tagFilter");
const includePrivate = document.getElementById("includePrivate");
const calPrev = document.getElementById("calPrev");
const calNext = document.getElementById("calNext");
const calTitle = document.getElementById("calTitle");
const calDows = document.getElementById("calDows");
const calGrid = document.getElementById("calGrid");
const kpiRow = document.getElementById("kpiRow");
const yearHeatmap = document.getElementById("yearHeatmap");
const yearPrev = document.getElementById("yearPrev");
const yearNext = document.getElementById("yearNext");
const yearLabel = document.getElementById("yearLabel");
const hourMatrix = document.getElementById("hourMatrix");
const tagChart = document.getElementById("tagChart");
const deviceChart = document.getElementById("deviceChart");
const monthChart = document.getElementById("monthChart");
const hourChart = document.getElementById("hourChart");
const dayChart = document.getElementById("dayChart");
const exportCsvBtn = document.getElementById("exportCsvBtn");
const exportJsonBtn = document.getElementById("exportJsonBtn");
const exportStatus = document.getElementById("exportStatus");

wireLogout(logoutBtn);

/** @type {object[]} */
let allSessions = [];
/** @type {'today'|'week'|'month'|'year'|'all'|'custom'} */
let preset = "all";
/** @type {string|null} */
let rangeFrom = null;
/** @type {string|null} */
let rangeTo = null;
let calMonth = new Date();
calMonth.setDate(1);
calMonth.setHours(0, 0, 0, 0);
/** @type {string|null} */
let calAnchor = null;
let heatYear = new Date().getFullYear();
let syncingUrl = false;

function todayKey() {
  return tnDayKey(new Date());
}

function applyPreset(name, { skipUrl } = {}) {
  preset = name;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  if (name === "today") {
    rangeFrom = tnDayKey(now);
    rangeTo = rangeFrom;
  } else if (name === "week") {
    const mon = tnMondayOf(now);
    rangeFrom = tnDayKey(mon);
    rangeTo = tnDayKey(now);
  } else if (name === "month") {
    rangeFrom = `${now.getFullYear()}-${tnPad2(now.getMonth() + 1)}-01`;
    rangeTo = tnDayKey(now);
  } else if (name === "year") {
    rangeFrom = `${now.getFullYear()}-01-01`;
    rangeTo = tnDayKey(now);
  } else if (name === "all") {
    rangeFrom = null;
    rangeTo = null;
  }
  // custom keeps existing from/to
  if (fromDate) fromDate.value = rangeFrom || "";
  if (toDate) toDate.value = rangeTo || "";
  if (rangeFrom) {
    const d = tnParseDayKey(rangeFrom);
    if (d) {
      calMonth = new Date(d.getFullYear(), d.getMonth(), 1);
      heatYear = d.getFullYear();
    }
  }
  syncPresetUi();
  paintAll();
  if (!skipUrl) writeUrl();
}

function syncPresetUi() {
  presetSwitch?.querySelectorAll("[data-preset]").forEach((btn) => {
    const on = btn.getAttribute("data-preset") === preset;
    btn.classList.toggle("is-active", on);
  });
}

function filtered() {
  return filterSessions(allSessions, {
    from: rangeFrom,
    to: rangeTo,
    device: deviceFilter?.value || "",
    tagPrefix: tagFilter?.value || "",
    includePrivate: Boolean(includePrivate?.checked),
  });
}

function paintFiltersOptions() {
  const devices = listDevices(allSessions);
  const tags = listTagPaths(allSessions);
  const curDev = deviceFilter?.value || "";
  const curTag = tagFilter?.value || "";
  if (deviceFilter) {
    deviceFilter.innerHTML = `<option value="">${escapeHtml(
      t("insight.device_all")
    )}</option>${devices
      .map(
        (d) =>
          `<option value="${escapeHtml(d)}">${escapeHtml(localizeDevice(d))}</option>`
      )
      .join("")}`;
    deviceFilter.value = devices.includes(curDev) ? curDev : "";
  }
  if (tagFilter) {
    tagFilter.innerHTML = `<option value="">${escapeHtml(
      t("insight.tag_all")
    )}</option>${tags
      .map((tag) => `<option value="${escapeHtml(tag)}">#${escapeHtml(tag)}</option>`)
      .join("")}`;
    tagFilter.value = tags.includes(curTag) ? curTag : "";
  }
}

function paintKpis() {
  if (!kpiRow) return;
  const summary = summarizeSessions(filtered());
  const cards = [
    {
      label: t("insight.kpi_total"),
      value: formatDuration(summary.totalMinutes),
      primary: true,
    },
    { label: t("summary.sessions"), value: String(summary.totalSessions) },
    { label: t("summary.active_days"), value: String(summary.activeDays) },
    {
      label: t("insight.kpi_per_day"),
      value: formatDuration(summary.avgPerActiveDay),
    },
    {
      label: t("summary.avg_session"),
      value: formatDuration(summary.averageMinutes),
    },
  ];
  kpiRow.innerHTML = cards
    .map(
      (c) =>
        `<article class="card insight-kpi${c.primary ? " is-primary" : ""}"><div class="label">${escapeHtml(
          c.label
        )}</div><div class="value">${escapeHtml(c.value)}</div></article>`
    )
    .join("");
}

function paintCalendar() {
  if (!calGrid || !calTitle) return;
  const y = calMonth.getFullYear();
  const m = calMonth.getMonth();
  calTitle.textContent = t("insight.cal_title", {
    y,
    m: tnPad2(m + 1),
  });
  if (calDows) {
    const labels = [
      t("insight.dow_mon"),
      t("insight.dow_tue"),
      t("insight.dow_wed"),
      t("insight.dow_thu"),
      t("insight.dow_fri"),
      t("insight.dow_sat"),
      t("insight.dow_sun"),
    ];
    calDows.innerHTML = labels.map((l) => `<span>${escapeHtml(l)}</span>`).join("");
  }

  const byDay = summarizeSessions(allSessions).byDay;
  const first = new Date(y, m, 1);
  const startPad = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const today = todayKey();
  const cells = [];
  for (let i = 0; i < startPad; i += 1) {
    cells.push('<span class="insight-cal-cell is-blank" aria-hidden="true"></span>');
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const key = `${y}-${tnPad2(m + 1)}-${tnPad2(day)}`;
    const minutes = byDay.get(key) || 0;
    const level = tnHeatLevel(minutes);
    const inRange =
      rangeFrom && rangeTo
        ? key >= rangeFrom && key <= rangeTo
        : rangeFrom
          ? key === rangeFrom
          : false;
    const cls = [
      "insight-cal-cell",
      minutes > 0 ? "has" : "",
      key === today ? "is-today" : "",
      inRange ? "is-in-range" : "",
      rangeFrom === key || rangeTo === key ? "is-edge" : "",
    ]
      .filter(Boolean)
      .join(" ");
    cells.push(
      `<button type="button" class="${cls}" data-day="${key}" data-level="${level}" title="${escapeHtml(
        `${key} · ${formatDuration(minutes)}`
      )}"><span class="num">${day}</span></button>`
    );
  }
  calGrid.innerHTML = cells.join("");
}

function paintYearHeatmap() {
  if (!yearHeatmap || !yearLabel) return;
  yearLabel.textContent = String(heatYear);
  const byDay = summarizeSessions(allSessions).byDay;
  const jan1 = new Date(heatYear, 0, 1);
  const start = tnMondayOf(jan1);
  const end = new Date(heatYear, 11, 31);
  const today = todayKey();
  const cells = [];
  // weekday labels column
  const dows = [
    t("insight.dow_mon"),
    "",
    t("insight.dow_wed"),
    "",
    t("insight.dow_fri"),
    "",
    "",
  ];
  cells.push(
    `<div class="year-heat-dows">${dows
      .map((d) => `<span>${escapeHtml(d)}</span>`)
      .join("")}</div>`
  );
  cells.push('<div class="year-heat-grid">');
  let cursor = new Date(start);
  let guard = 0;
  while (cursor <= end || (cursor.getDay() + 6) % 7 !== 0) {
    if (guard++ > 400) break;
    const key = tnDayKey(cursor);
    const inYear = cursor.getFullYear() === heatYear;
    const future = key > today;
    const minutes = inYear && !future ? byDay.get(key) || 0 : 0;
    const level = inYear && !future ? tnHeatLevel(minutes) : 0;
    const selected =
      rangeFrom && rangeTo
        ? key >= rangeFrom && key <= rangeTo
        : rangeFrom === key;
    cells.push(
      `<button type="button" class="heat-cell${selected ? " is-selected" : ""}${
        !inYear || future ? " is-muted" : ""
      }" data-day="${key}" data-level="${level}" ${
        !inYear || future ? "disabled" : ""
      } title="${escapeHtml(
        inYear && !future ? `${key} · ${formatDuration(minutes)}` : key
      )}"></button>`
    );
    cursor = tnAddDays(cursor, 1);
    if (cursor.getFullYear() > heatYear && (cursor.getDay() + 6) % 7 === 0) break;
  }
  cells.push("</div>");
  yearHeatmap.innerHTML = cells.join("");
}

function paintMatrix() {
  if (!hourMatrix) return;
  const grid = hourWeekMatrix(filtered());
  let max = 0;
  for (const row of grid) for (const v of row) if (v > max) max = v;
  const dows = [
    t("insight.dow_mon"),
    t("insight.dow_tue"),
    t("insight.dow_wed"),
    t("insight.dow_thu"),
    t("insight.dow_fri"),
    t("insight.dow_sat"),
    t("insight.dow_sun"),
  ];
  let html = '<div class="hour-matrix-inner"><div class="hour-matrix-corner"></div>';
  for (let h = 0; h < 24; h += 1) {
    html += `<div class="hour-matrix-h">${tnPad2(h)}</div>`;
  }
  for (let d = 0; d < 7; d += 1) {
    html += `<div class="hour-matrix-d">${escapeHtml(dows[d])}</div>`;
    for (let h = 0; h < 24; h += 1) {
      const v = grid[d][h];
      const level =
        v <= 0 ? 0 : max <= 0 ? 0 : Math.min(4, Math.ceil((v / max) * 4));
      html += `<div class="hour-matrix-cell" data-level="${level}" title="${escapeHtml(
        `${dows[d]} ${tnPad2(h)}:00 · ${formatDuration(v)}`
      )}"></div>`;
    }
  }
  html += "</div>";
  hourMatrix.innerHTML = html;
}

function paintBreakdowns() {
  const list = filtered();
  const summary = summarizeSessions(list);
  const tags = summarizeByTag(list);
  const tagRows = tags.roots.map((r) => ({ name: r.tag, minutes: r.minutes }));
  if (tags.untagged > 0) {
    tagRows.push({ name: t("insight.untagged"), minutes: tags.untagged });
  }
  renderBars(tagChart, tagRows.slice(0, 16), "name", "minutes");
  renderBars(deviceChart, summary.devices.slice(0, 12), "device", "minutes");
  const months = summarizeByMonth(list);
  renderBars(
    monthChart,
    months.slice(-24).reverse().map((m) => ({ name: m.month, minutes: m.minutes })),
    "name",
    "minutes"
  );
  renderBars(
    hourChart,
    summary.hours.filter((h) => h.minutes > 0),
    "hour",
    "minutes"
  );
  // fix hour labels via custom if needed — renderBars shows raw hour number
  if (hourChart && summary.hours.some((h) => h.minutes > 0)) {
    const max = Math.max(...summary.hours.map((h) => h.minutes), 0.1);
    hourChart.innerHTML = summary.hours
      .map((item) => {
        const pct = Math.max(2, Math.round((item.minutes / max) * 100));
        const name = `${tnPad2(item.hour)}:00`;
        return `<div class="bar-row">
          <div class="name">${escapeHtml(name)}</div>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
          <div class="num">${formatDuration(item.minutes)}</div>
        </div>`;
      })
      .join("");
  }
  renderBars(
    dayChart,
    summary.days.slice(-21).reverse(),
    "date",
    "minutes"
  );
}

function paintAll() {
  paintCalendar();
  paintKpis();
  paintYearHeatmap();
  paintMatrix();
  paintBreakdowns();
}

function onCalDayClick(key) {
  if (!calAnchor || (rangeFrom && rangeTo && rangeFrom !== rangeTo)) {
    calAnchor = key;
    rangeFrom = key;
    rangeTo = key;
  } else if (calAnchor === key) {
    calAnchor = null;
    // keep single day
  } else {
    const a = calAnchor < key ? calAnchor : key;
    const b = calAnchor < key ? key : calAnchor;
    rangeFrom = a;
    rangeTo = b;
    calAnchor = null;
  }
  preset = "custom";
  if (fromDate) fromDate.value = rangeFrom || "";
  if (toDate) toDate.value = rangeTo || "";
  heatYear = Number(String(rangeFrom || key).slice(0, 4)) || heatYear;
  syncPresetUi();
  paintAll();
  writeUrl();
}

function writeUrl() {
  if (syncingUrl) return;
  const params = new URLSearchParams();
  if (preset && preset !== "custom") params.set("preset", preset);
  if (rangeFrom) params.set("from", rangeFrom);
  if (rangeTo) params.set("to", rangeTo);
  if (deviceFilter?.value) params.set("device", deviceFilter.value);
  if (tagFilter?.value) params.set("tag", tagFilter.value);
  if (includePrivate && !includePrivate.checked) params.set("private", "0");
  if (heatYear) params.set("year", String(heatYear));
  const qs = params.toString();
  const next = qs ? `/stats?${qs}` : "/stats";
  history.replaceState(null, "", next);
}

function readUrl() {
  syncingUrl = true;
  try {
    const params = new URLSearchParams(location.search);
    const p = params.get("preset");
    const from = params.get("from");
    const to = params.get("to");
    const device = params.get("device") || "";
    const tag = params.get("tag") || "";
    const priv = params.get("private");
    const year = Number(params.get("year"));
    if (deviceFilter) deviceFilter.value = device;
    if (tagFilter) tagFilter.value = tag;
    if (includePrivate) includePrivate.checked = priv !== "0";
    if (year >= 2000 && year <= 2100) heatYear = year;
    if (from || to) {
      preset = p === "custom" || !p ? "custom" : p;
      rangeFrom = from;
      rangeTo = to || from;
      if (fromDate) fromDate.value = rangeFrom || "";
      if (toDate) toDate.value = rangeTo || "";
      const d = tnParseDayKey(rangeFrom);
      if (d) calMonth = new Date(d.getFullYear(), d.getMonth(), 1);
      syncPresetUi();
    } else if (p && ["today", "week", "month", "year", "all"].includes(p)) {
      applyPreset(p, { skipUrl: true });
    } else {
      applyPreset("all", { skipUrl: true });
    }
  } finally {
    syncingUrl = false;
  }
}

function csvCell(value) {
  const text = String(value ?? "");
  if (/[",\n]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}

function downloadText(filename, text, mime) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function exportCsv() {
  const rows = filtered();
  if (exportStatus) {
    exportStatus.textContent = rows.length
      ? t("app.export_done", { n: rows.length })
      : t("app.export_empty");
  }
  if (!rows.length) return;
  const header = [
    "started_at",
    "ended_at",
    "minutes",
    "note",
    "details",
    "device",
    "tags",
    "private",
  ];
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
        (session.tags || []).join("|"),
        session.isPrivate ? "1" : "0",
      ]
        .map(csvCell)
        .join(",")
    );
  }
  downloadText(
    `ticknote-stats-${todayKey()}.csv`,
    `\uFEFF${lines.join("\n")}`,
    "text/csv;charset=utf-8"
  );
}

function exportJson() {
  const rows = filtered();
  if (exportStatus) {
    exportStatus.textContent = rows.length
      ? t("app.export_done", { n: rows.length })
      : t("app.export_empty");
  }
  if (!rows.length) return;
  downloadText(
    `ticknote-stats-${todayKey()}.json`,
    JSON.stringify(rows, null, 2),
    "application/json"
  );
}

async function load() {
  const me = await requireAuthOrRedirect();
  if (!me) return;
  if (typeof syncAuthChrome === "function") {
    await syncAuthChrome({ me });
  }
  if (publicLink && me.isPublic && me.username) {
    publicLink.href = `/${encodeURIComponent(me.username)}/public`;
    publicLink.classList.remove("hidden");
  }
  const data = await api("/api/sessions");
  allSessions = Array.isArray(data.sessions) ? data.sessions : [];
  paintFiltersOptions();
  readUrl();
  // re-apply device/tag after options painted
  const params = new URLSearchParams(location.search);
  if (deviceFilter && params.get("device")) deviceFilter.value = params.get("device");
  if (tagFilter && params.get("tag")) tagFilter.value = params.get("tag");
  paintAll();
  writeUrl();
}

presetSwitch?.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-preset]");
  if (!btn) return;
  calAnchor = null;
  applyPreset(btn.getAttribute("data-preset") || "all");
});

fromDate?.addEventListener("change", () => {
  rangeFrom = fromDate.value || null;
  rangeTo = toDate?.value || rangeFrom;
  preset = "custom";
  calAnchor = null;
  syncPresetUi();
  paintAll();
  writeUrl();
});

toDate?.addEventListener("change", () => {
  rangeTo = toDate.value || null;
  rangeFrom = fromDate?.value || rangeTo;
  preset = "custom";
  calAnchor = null;
  syncPresetUi();
  paintAll();
  writeUrl();
});

deviceFilter?.addEventListener("change", () => {
  paintAll();
  writeUrl();
});
tagFilter?.addEventListener("change", () => {
  paintAll();
  writeUrl();
});
includePrivate?.addEventListener("change", () => {
  paintAll();
  writeUrl();
});

calPrev?.addEventListener("click", () => {
  calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1);
  paintCalendar();
});
calNext?.addEventListener("click", () => {
  calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1);
  paintCalendar();
});

calGrid?.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-day]");
  if (!btn) return;
  onCalDayClick(btn.getAttribute("data-day"));
});

yearPrev?.addEventListener("click", () => {
  heatYear -= 1;
  paintYearHeatmap();
  writeUrl();
});
yearNext?.addEventListener("click", () => {
  heatYear += 1;
  paintYearHeatmap();
  writeUrl();
});

yearHeatmap?.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-day]");
  if (!btn || btn.disabled) return;
  onCalDayClick(btn.getAttribute("data-day"));
});

exportCsvBtn?.addEventListener("click", exportCsv);
exportJsonBtn?.addEventListener("click", exportJson);
refreshBtn?.addEventListener("click", () => load().catch(console.error));

window.addEventListener("ticknote:localechange", () => {
  paintFiltersOptions();
  paintAll();
});

load().catch((err) => {
  console.error(err);
  location.href = "/login";
});
