/* ============================================================
   TickNote · public timeline page
   公开页只读渲染：单日视图（左右滑切天）、日历选日期、可折叠统计；
   不含任何内部 ID / 设备调试字段
   ============================================================ */
(function () {
  "use strict";

  var TZ = "Asia/Shanghai";
  var LS_LANG = "tn_public_lang";
  var LS_THEME = "tn_public_theme";
  var LS_DAY_ORDER = "tn_public_day_order";

  var WEEK_ZH = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
  var WEEK_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var WEEK_ZH_SHORT = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  var WEEK_EN_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var MON_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  var TEXT = {
    zh: {
      brand: "时间轴",
      today: "今天",
      yesterday: "昨天",
      weekdays: WEEK_ZH,
      weekdaysShort: WEEK_ZH_SHORT,
      dayLabel: function (y, m, d) {
        return m + "月" + d + "日";
      },
      chipLabel: function (m, d) {
        return m + "/" + d;
      },
      records: function (n) {
        return n + " 条记录";
      },
      total: function (v) {
        return "共 " + v;
      },
      daySum: function (n, v) {
        return n + " 条 · 共 " + v;
      },
      last: function (v) {
        return "最后更新 · " + v;
      },
      since: "起",
      overnight: "跨夜",
      statsTitle: "这段时间",
      statsShow: "统计",
      statsHide: "收起",
      sTotal: "累计记录",
      sSessions: "记录条数",
      sDays: "记录天数",
      sAvg: "平均每条（除睡眠）",
      sAvgDay: "平均每天（除睡眠）",
      sWords: "总字数",
      sAvgTitle: "平均标题长度",
      sDetails: "详细备注个数",
      sAttachments: "附件个数",
      sDevices: "记录来源",
      untitled: "未记录内容",
      images: function (n) {
        return n + " 张图";
      },
      expand: "展开全文",
      collapse: "收起",
      footNoteHtml:
        '由 <a href="https://timeline.wangyang.wiki/" target="_blank" rel="noopener">TickNote</a> 记录 · 时间为北京时间 GMT+8',
      notFoundTitle: "找不到这个页面",
      notFoundBody: "公开主页的地址形如 /用户名/public。",
      errorTitle: "暂时打不开",
      errorBody: "网络或服务出了点问题，稍后再试。",
      retry: "重试",
      empty: "还没有记录",
      langBtn: "EN",
      langAria: "Switch to English",
      themeAria: "切换深浅色",
      homeDay: "回到今天",
      calBtnIdle: "选择日期",
      calBtnLabel: function (m, d) {
        return m + "月" + d + "日";
      },
      dayBarLabel: function (m, d, week) {
        return m + "月" + d + "日 " + week;
      },
      calMonth: function (y, m) {
        return y + "年" + m + "月";
      },
      calWeek: ["日", "一", "二", "三", "四", "五", "六"],
      calLegend: "有记录",
      calToday: "回到今天",
      calHint: "点亮的日期直接切到当天",
      calPrev: "上个月",
      calNext: "下个月",
      rhythmBtn: "节奏",
      rhythmTitle: "年度节奏",
      rhythmCaption: "一整年按天着色。越深分钟越多。点击有记录的一天可跳转。",
      rhythmHint: "只有有记录的日期可以点击",
      rhythmLess: "少",
      rhythmMore: "多",
      rhythmPrev: "上一年",
      rhythmNext: "下一年",
      rhythmYearLabel: function (y) {
        return y + "年";
      },
      rhythmDays: function (n) {
        return n + " 天有记录";
      },
      rhythmDows: ["一", "", "三", "", "五", "", ""],
      noRecords: "无记录",
      close: "关闭",
      prevDay: "上一天",
      nextDay: "下一天",
      olderDay: "看更早的一天",
      newestHint: "已经是最新的一天",
      oldestHint: "已经是最早的一天",
      swipeHint: "左右滑动切换日期 · 左新右早",
      sortAsc: "正序",
      sortDesc: "倒序",
      sortAscAria: "当前正序（早→晚），点击改为倒序",
      sortDescAria: "当前倒序（晚→早），点击改为正序",
      dayOf: function (i, n) {
        return i + " / " + n;
      },
      coverAria: function (durtext, pct, isToday) {
        return (
          (isToday ? "今天已记录 " : "这一天已记录 ") +
          durtext +
          "，占 24 小时的 " +
          pct +
          "%" +
          (isToday ? "；竖线是现在" : "")
        );
      },
      coverTip: function (t1, t2, note) {
        if (t2 && t2 !== t1) return t1 + "–" + t2 + " · " + note;
        return t1 + " · " + note;
      },
    },
    en: {
      brand: "Timeline",
      today: "Today",
      yesterday: "Yesterday",
      weekdays: WEEK_EN,
      weekdaysShort: WEEK_EN_SHORT,
      dayLabel: function (y, m, d) {
        return MON_EN[m - 1] + " " + d;
      },
      chipLabel: function (m, d) {
        return m + "/" + d;
      },
      records: function (n) {
        return n + " records";
      },
      total: function (v) {
        return v + " total";
      },
      daySum: function (n, v) {
        return n + (n === 1 ? " record · " : " records · ") + v;
      },
      last: function (v) {
        return "Updated · " + v;
      },
      since: "on",
      overnight: "overnight",
      statsTitle: "In this period",
      statsShow: "Stats",
      statsHide: "Hide",
      sTotal: "Total time",
      sSessions: "Records",
      sDays: "Active days",
      sAvg: "Avg / record (ex. sleep)",
      sAvgDay: "Avg / day (ex. sleep)",
      sWords: "Total characters",
      sAvgTitle: "Avg title length",
      sDetails: "With details",
      sAttachments: "Attachments",
      sDevices: "Devices",
      untitled: "No note",
      images: function (n) {
        return n + (n === 1 ? " image" : " images");
      },
      expand: "Read more",
      collapse: "Show less",
      footNoteHtml:
        'Recorded with <a href="https://timeline.wangyang.wiki/" target="_blank" rel="noopener">TickNote</a> · times in Beijing (GMT+8)',
      notFoundTitle: "Page not found",
      notFoundBody: "Public pages live at /username/public.",
      errorTitle: "Can’t open this page",
      errorBody: "Something went wrong on the way. Please try again.",
      retry: "Try again",
      empty: "No records yet",
      langBtn: "中",
      langAria: "切换到中文",
      themeAria: "Toggle dark mode",
      homeDay: "Back to today",
      calBtnIdle: "Pick a date",
      calBtnLabel: function (m, d) {
        return MON_EN[m - 1] + " " + d;
      },
      dayBarLabel: function (m, d, week) {
        return MON_EN[m - 1] + " " + d + " · " + week;
      },
      calMonth: function (y, m) {
        return MON_EN[m - 1] + " " + y;
      },
      calWeek: ["S", "M", "T", "W", "T", "F", "S"],
      calLegend: "Has records",
      calToday: "Today",
      calHint: "A highlighted date jumps straight to that day",
      calPrev: "Previous month",
      calNext: "Next month",
      rhythmBtn: "Rhythm",
      rhythmTitle: "Year rhythm",
      rhythmCaption:
        "One year of days. Darker means more minutes. Tap a day with records to jump.",
      rhythmHint: "Only days with records are clickable",
      rhythmLess: "Less",
      rhythmMore: "More",
      rhythmPrev: "Previous year",
      rhythmNext: "Next year",
      rhythmYearLabel: function (y) {
        return String(y);
      },
      rhythmDays: function (n) {
        return n + (n === 1 ? " day with records" : " days with records");
      },
      rhythmDows: ["M", "", "W", "", "F", "", ""],
      noRecords: "No records",
      close: "Close",
      prevDay: "Previous day",
      nextDay: "Next day",
      olderDay: "Earlier day",
      newestHint: "This is the latest day",
      oldestHint: "This is the earliest day",
      swipeHint: "Swipe: newer ← → earlier",
      sortAsc: "Oldest",
      sortDesc: "Newest",
      sortAscAria: "Oldest first. Tap for newest first",
      sortDescAria: "Newest first. Tap for oldest first",
      dayOf: function (i, n) {
        return i + " / " + n;
      },
      coverAria: function (durtext, pct, isToday) {
        return (
          (isToday ? "Recorded today: " : "Recorded: ") +
          durtext +
          ", " +
          pct +
          "% of the 24-hour day" +
          (isToday ? "; the tick marks now" : "")
        );
      },
      coverTip: function (t1, t2, note) {
        if (t2 && t2 !== t1) return t1 + "–" + t2 + " · " + note;
        return t1 + " · " + note;
      },
    },
  };

  /* ---------------- 语言 / 主题 ---------------- */

  function readLS(key) {
    try {
      return localStorage.getItem(key) || "";
    } catch (e) {
      return "";
    }
  }

  function writeLS(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (e) {}
  }

  var locale = "zh";
  var storedLang = readLS(LS_LANG);
  if (storedLang === "zh" || storedLang === "en") {
    locale = storedLang;
  }

  // desc = 晚→早（默认）；asc = 早→晚
  var dayOrder = readLS(LS_DAY_ORDER) === "asc" ? "asc" : "desc";

  function L() {
    return TEXT[locale];
  }

  function motionOK() {
    return !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  /* ---------------- 时间与格式化 ---------------- */

  var fmtTime = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  var fmtKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function clock(iso) {
    var d = iso ? new Date(iso) : null;
    if (!d || isNaN(d.getTime())) return "";
    var parts = fmtTime.formatToParts(d);
    var h = "00";
    var m = "00";
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].type === "hour") h = parts[i].value;
      if (parts[i].type === "minute") m = parts[i].value;
    }
    return h + ":" + m;
  }

  function dayKey(iso) {
    var d = iso ? new Date(iso) : null;
    if (!d || isNaN(d.getTime())) return "";
    return fmtKey.format(d); // YYYY-MM-DD
  }

  function keyParts(key) {
    var a = String(key || "").split("-");
    return { y: Number(a[0]), m: Number(a[1]), d: Number(a[2]) };
  }

  function keyOf(y, m, d) {
    return y + "-" + pad2(m) + "-" + pad2(d);
  }

  function weekdayOf(key) {
    var p = keyParts(key);
    return new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay();
  }

  function shiftedKey(key, days) {
    var p = keyParts(key);
    var dt = new Date(Date.UTC(p.y, p.m - 1, p.d + days));
    return keyOf(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }

  function monthIndex(y, m) {
    return y * 12 + (m - 1);
  }

  function round1(n) {
    return Math.round((Number(n) || 0) * 10) / 10;
  }

  function durationZh(min) {
    var m = Math.max(0, Number(min) || 0);
    if (m < 1) return Math.max(1, Math.round(m * 60)) + " 秒";
    if (m < 60) return round1(m) + " 分钟";
    var tot = Math.round(m);
    var h = Math.floor(tot / 60);
    var r = tot - h * 60;
    if (h < 24) return r > 0 ? h + " 小时 " + r + " 分" : h + " 小时";
    var d = Math.floor(h / 24);
    var hh = h - d * 24;
    return hh > 0 ? d + " 天 " + hh + " 小时" : d + " 天";
  }

  function durationEn(min) {
    var m = Math.max(0, Number(min) || 0);
    if (m < 1) return Math.max(1, Math.round(m * 60)) + " s";
    if (m < 60) return round1(m) + " min";
    var tot = Math.round(m);
    var h = Math.floor(tot / 60);
    var r = tot - h * 60;
    if (h < 24) return r > 0 ? h + " h " + r + " min" : h + " h";
    var d = Math.floor(h / 24);
    var hh = h - d * 24;
    return hh > 0 ? d + " d " + hh + " h" : d + " d";
  }

  // 单天合计：始终用“小时 / 分”，比“1 天”更好读
  function durHours(min) {
    var tot = Math.round(Math.max(0, Number(min) || 0));
    var h = Math.floor(tot / 60);
    var r = tot - h * 60;
    if (h < 1) return locale === "zh" ? r + " 分钟" : r + " min";
    if (locale === "zh") return r > 0 ? h + " 小时 " + r + " 分" : h + " 小时";
    return r > 0 ? h + " h " + r + " min" : h + " h";
  }

  function dur(min) {
    return locale === "zh" ? durationZh(min) : durationEn(min);
  }

  /* ---------------- 覆盖条：一天里有多少时间有记录 ---------------- */

  function tzOffsetMs(date) {
    // 该 UTC 时刻在 TZ 的偏移（毫秒）
    var dtf = new Intl.DateTimeFormat("en-US", {
      timeZone: TZ, hour12: false,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
    });
    var p = {};
    dtf.formatToParts(date).forEach(function (x) {
      if (x.type !== "literal") p[x.type] = x.value;
    });
    var asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, (+p.hour) % 24, +p.minute, +p.second);
    return asUTC - date.getTime();
  }

  function dayStartMs(key) {
    var kp = keyParts(key);
    var guess = Date.UTC(kp.y, kp.m - 1, kp.d);
    return guess - tzOffsetMs(new Date(guess));
  }

  function sessionRangeMsForCover(s) {
    var from = new Date(s.startedAt || sessionWhen(s)).getTime();
    if (!Number.isFinite(from)) return null;
    var to;
    if (s.endedAt) {
      to = new Date(s.endedAt).getTime();
      if (!Number.isFinite(to)) to = from;
    } else if (Number(s.minutes) > 0) {
      to = from + Number(s.minutes) * 60000;
    } else {
      to = from + 60000;
    }
    if (!(to > from)) to = from + 60000;
    return { from: from, to: to };
  }

  function dayCoverage(list, key) {
    var dayStart = dayStartMs(key);
    var dayEnd = dayStart + 24 * 3600 * 1000;
    var pieces = [];
    (list || []).forEach(function (s) {
      if (!s || s.deleted) return;
      var range = sessionRangeMsForCover(s);
      if (!range) return;
      var a = Math.max(range.from, dayStart);
      var b = Math.min(range.to, dayEnd);
      if (!(b > a)) return;
      var note = sessionTitleText(s) || L().untitled;
      var fullStart = clock(new Date(range.from).toISOString());
      var fullEnd = clock(new Date(range.to).toISOString());
      var cross =
        dayKey(new Date(range.from).toISOString()) !==
        dayKey(new Date(range.to).toISOString());
      var tip = L().coverTip(fullStart, fullEnd, note);
      if (cross) tip += " · " + L().overnight;
      pieces.push({
        from: a,
        to: b,
        note: note,
        tip: tip,
      });
    });
    pieces.sort(function (x, y) {
      return x.from - y.from || x.to - y.to;
    });

    // 覆盖率仍按合并区间算，避免重叠重复累计
    var merged = [];
    pieces.forEach(function (p) {
      if (!merged.length || p.from > merged[merged.length - 1][1]) {
        merged.push([p.from, p.to]);
      } else if (p.to > merged[merged.length - 1][1]) {
        merged[merged.length - 1][1] = p.to;
      }
    });
    var totalMs = 0;
    merged.forEach(function (r) {
      totalMs += r[1] - r[0];
    });
    var minutes = Math.round(totalMs / 60000);
    var pct = Math.round((totalMs / 86400000) * 100);
    if (pct < 0) pct = 0;
    if (pct > 100) pct = 100;

    var segs = pieces.map(function (p) {
      return {
        left: ((p.from - dayStart) / 86400000) * 100,
        width: ((p.to - p.from) / 86400000) * 100,
        tip: p.tip,
        note: p.note,
      };
    });
    return { segs: segs, minutes: minutes, pct: pct };
  }

  function coverBarHtml(day) {
    // 必须用全量 sessions：跨夜记录归在开始那天，但仍要画到次日 0 点之后
    var source =
      state.sessions && state.sessions.length ? state.sessions : day.list || [];
    var cov = dayCoverage(source, day.key);
    var isToday = day.key === dayKey(new Date().toISOString());
    var label = L().coverAria(dur(cov.minutes), cov.pct, isToday);
    var segs = "";
    var i;
    for (i = 0; i < cov.segs.length; i++) {
      var seg = cov.segs[i];
      var w = Math.max(seg.width, 0.12);
      segs +=
        '<button type="button" class="cover-seg" style="left:' +
        seg.left.toFixed(3) +
        "%;width:" +
        w.toFixed(3) +
        '%" data-tip="' +
        escapeHtml(seg.tip) +
        '" aria-label="' +
        escapeHtml(seg.tip) +
        '"></button>';
    }
    var nowHtml = "";
    if (isToday) {
      var offset = Date.now() - dayStartMs(day.key);
      if (offset >= 0 && offset < 86400000) {
        nowHtml =
          '<i class="cover-now" style="left:' +
          ((offset / 86400000) * 100).toFixed(3) +
          '%" aria-hidden="true"></i>';
      }
    }
    return (
      '<div class="day-cover" aria-label="' +
      escapeHtml(label) +
      '">' +
      '<span class="cover-track">' +
      '<span class="cover-fill">' +
      segs +
      "</span>" +
      nowHtml +
      "</span>" +
      '<span class="cover-txt" aria-hidden="true">' +
      cov.pct +
      "%</span>" +
      "</div>"
    );
  }

  function escapeHtml(text) {
    return String(text == null ? "" : text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* ---------------- 展示清洗（去掉设备内部字段） ---------------- */

  function cleanDevice(raw) {
    var s = String(raw || "").trim();
    if (!s) return "";
    var parts = s.split(/\s*[·•]\s*/).filter(Boolean);
    var kept = parts.filter(function (p) {
      return !/^ticknote$/i.test(p.trim());
    });
    var out = (kept.length ? kept : parts).join(" · ");
    out = out.replace(/^TickNote\s*[·•]?\s*/i, "").trim() || s;
    if (/^iOS$/i.test(out)) out = "iPhone";
    return out;
  }

  // 去掉坐标、起点/终点轨迹等调试性细节，保留距离/时长这类可读信息
  function cleanDetails(text, noteText) {
    var s = String(text || "").trim();
    if (!s) return "";
    if (noteText && s === String(noteText).trim()) return "";

    s = s.replace(/[（(]\s*-?\d{1,3}\.\d{3,}\s*[,，]\s*-?\d{1,3}\.\d{3,}\s*[)）]/g, "");
    s = s.replace(/[；;,，]?\s*(起点|from)[\s\S]{0,60}?→\s*[\s\S]{0,80}?(?=[。；;]|$)/g, "");
    s = s.replace(/[（(]\s*[)）]/g, "");
    s = s.replace(/[ \t]{2,}/g, " ");
    s = s.replace(/[；;]\s*$/g, "");
    s = s.replace(/^\s*[；;]\s*/, "");
    return s.trim();
  }

  var DEVICE_COLORS = {
    "公司电脑": "#6b8cae",
    MacBook: "#8f7bb5",
    Pickle: "#5f9e84",
    iPhone: "#c1932f",
  };
  var PALETTE = ["#6b8cae", "#8f7bb5", "#5f9e84", "#c1932f", "#b8734f", "#5b8f9e"];

  function deviceColor(name) {
    if (DEVICE_COLORS[name]) return DEVICE_COLORS[name];
    var h = 0;
    for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
    return PALETTE[h % PALETTE.length];
  }

  /* ---------------- DOM ---------------- */

  var el = {
    hero: document.getElementById("hero"),
    title: document.getElementById("pageTitle"),
    bio: document.getElementById("bio"),
    heroAvatar: document.getElementById("heroAvatar"),
    heroAvatarImg: document.getElementById("heroAvatarImg"),
    heroNote: document.getElementById("heroNote"),
    statsToggle: document.getElementById("statsToggle"),
    statsToggleLabel: document.getElementById("statsToggleLabel"),
    statsPanel: document.getElementById("statsPanel"),
    dayBar: document.getElementById("dayBar"),
    dayLabel: document.getElementById("dayLabel"),
    dayLabelBtn: document.getElementById("dayLabelBtn"),
    homeDayBtn: document.getElementById("homeDayBtn"),
    prevDayBtn: document.getElementById("prevDayBtn"),
    nextDayBtn: document.getElementById("nextDayBtn"),
    timeline: document.getElementById("timeline"),
    dayStage: document.getElementById("dayStage"),
    coverTip: document.getElementById("coverTip"),
    lightbox: document.getElementById("lightbox"),
    lightboxScrim: document.getElementById("lightboxScrim"),
    lightboxImg: document.getElementById("lightboxImg"),
    lightboxCap: document.getElementById("lightboxCap"),
    lightboxClose: document.getElementById("lightboxClose"),
    lightboxPrev: document.getElementById("lightboxPrev"),
    lightboxNext: document.getElementById("lightboxNext"),
    footNote: document.getElementById("footNote"),
    brandLink: document.getElementById("brandLink"),
    brandText: document.getElementById("brandText"),
    langBtn: document.getElementById("langBtn"),
    themeBtn: document.getElementById("themeBtn"),
    themeColor: document.getElementById("themeColor"),
    metaDesc: document.getElementById("metaDesc"),
    ogTitle: document.getElementById("ogTitle"),
    ogDesc: document.getElementById("ogDesc"),
    calSheet: document.getElementById("calSheet"),
    calScrim: document.getElementById("calScrim"),
    calPanel: document.getElementById("calPanel"),
    calPrev: document.getElementById("calPrev"),
    calNext: document.getElementById("calNext"),
    calTitle: document.getElementById("calTitle"),
    calWeek: document.getElementById("calWeek"),
    calGrid: document.getElementById("calGrid"),
    calLegend: document.getElementById("calLegend"),
    calToday: document.getElementById("calToday"),
    calHint: document.getElementById("calHint"),
    rhythmBtn: document.getElementById("rhythmBtn"),
    rhythmBtnLabel: document.getElementById("rhythmBtnLabel"),
    rhythmPanel: document.getElementById("rhythmPanel"),
    rhythmPrev: document.getElementById("rhythmPrev"),
    rhythmNext: document.getElementById("rhythmNext"),
    rhythmYear: document.getElementById("rhythmYear"),
    rhythmMeta: document.getElementById("rhythmMeta"),
    rhythmHeat: document.getElementById("rhythmHeat"),
  };

  var state = {
    profile: null,
    summary: null,
    sessions: [],
    payload: null,
    status: "loading", // loading | ok | notfound | error
    username: "",
    days: [],
    statsOpen: false,
    activeDay: "",
    enterDir: "", // 进场动画方向：right（更早一天从右侧进来）/ left（更新一天从左侧进来）
  };

  // keys：所有有记录的日子，按时间正序（最旧在左 / [0]，最新在右）
  var dayIndex = { keys: [], map: {}, minKey: "", maxKey: "" };
  var dayFingerprint = "";
  var pollTimer = null;
  var pollInFlight = false;
  var sseSource = null;
  var sseWanted = false;
  /** Fallback poll when SSE is quiet (10–30s band). */
  var FALLBACK_POLL_MS = 20 * 1000;

  var cal = { open: false, y: 0, m: 0 };
  var rhythm = { open: false, y: 0 };

  function heatLevel(minutes) {
    var m = Number(minutes) || 0;
    if (m <= 0) return 0;
    if (m < 30) return 1;
    if (m < 90) return 2;
    if (m < 180) return 3;
    return 4;
  }

  function mondayOfLocal(date) {
    var d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
  }

  function addLocalDays(date, n) {
    var d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    d.setDate(d.getDate() + n);
    return d;
  }

  function localDayKey(date) {
    var p = function (n) {
      return String(n).padStart(2, "0");
    };
    return date.getFullYear() + "-" + p(date.getMonth() + 1) + "-" + p(date.getDate());
  }

  function usernameFromPath() {
    var parts = location.pathname.split("/").filter(Boolean);
    if (parts.length >= 2 && parts[1] === "public") return decodeURIComponent(parts[0]);
    return "";
  }

  function sessionWhen(s) {
    return s.endedAt || s.startedAt || s.updatedAt || "";
  }

  function sessionStartMs(s) {
    var t = new Date(s.startedAt || sessionWhen(s)).getTime();
    return isNaN(t) ? 0 : t;
  }

  /* ---------------- 渲染：首屏 ---------------- */

  function showPublicDevices() {
    var p = state.profile || {};
    return p.showPublicDevices !== false;
  }

  function renderHero() {
    var p = state.profile || {};
    var title = (p.publicTitle || "").trim() || (p.displayName || p.username || "") + "的时间线";
    if (locale === "en" && !(p.publicTitle || "").trim()) title = "Timeline";
    // Bio is user-configurable in Settings; empty means hide (no hard-coded slogan).
    var bio = (p.bio || "").trim();

    document.title = title + " · TickNote";
    if (el.metaDesc) el.metaDesc.setAttribute("content", bio || title);
    if (el.ogTitle) el.ogTitle.setAttribute("content", title);
    if (el.ogDesc) el.ogDesc.setAttribute("content", bio || title);
    if (el.brandText) el.brandText.textContent = (p.publicTitle || "").trim() || L().brand;

    el.title.textContent = title;
    if (el.heroAvatar && el.heroAvatarImg) {
      if (p.avatarUrl) {
        el.heroAvatar.hidden = false;
        el.heroAvatarImg.src = p.avatarUrl;
        el.heroAvatarImg.alt = p.displayName || p.username || "";
        var link = String(p.avatarLink || "").trim();
        if (link) {
          el.heroAvatar.setAttribute("href", link);
          el.heroAvatar.setAttribute("target", "_blank");
          el.heroAvatar.setAttribute("rel", "noopener noreferrer");
        } else {
          el.heroAvatar.removeAttribute("href");
          el.heroAvatar.removeAttribute("target");
          el.heroAvatar.removeAttribute("rel");
        }
      } else {
        el.heroAvatar.hidden = true;
        el.heroAvatarImg.removeAttribute("src");
        el.heroAvatarImg.alt = "";
        el.heroAvatar.removeAttribute("href");
        el.heroAvatar.removeAttribute("target");
        el.heroAvatar.removeAttribute("rel");
      }
    }
    if (el.bio) {
      if (bio) {
        el.bio.hidden = false;
        el.bio.textContent = bio;
      } else {
        el.bio.hidden = true;
        el.bio.textContent = "";
      }
    }
    el.hero.classList.remove("bad");
    el.hero.setAttribute("aria-busy", "false");

    var latest = null;
    var latestMs = 0;
    state.sessions.forEach(function (s) {
      var stamp = new Date(s.updatedAt || sessionWhen(s)).getTime();
      if (!Number.isFinite(stamp)) stamp = sessionStartMs(s);
      if (!latest || stamp > latestMs) {
        latest = s;
        latestMs = stamp;
      }
    });
    if (el.heroNote) {
      if (latest) {
        var whenIso = latest.updatedAt || sessionWhen(latest);
        var key = dayKey(whenIso);
        var kp = keyParts(key);
        el.heroNote.hidden = false;
        el.heroNote.textContent = L().last(
          L().dayLabel(kp.y, kp.m, kp.d) + " " + clock(whenIso)
        );
      } else {
        el.heroNote.hidden = true;
        el.heroNote.textContent = "";
      }
    }

    applyStatsButton();
  }

  /* ---------------- 统计（默认折叠） ---------------- */

  function applyStatsButton() {
    if (!el.statsToggle) return;
    el.statsToggle.setAttribute("aria-expanded", state.statsOpen ? "true" : "false");
    if (el.statsToggleLabel) {
      el.statsToggleLabel.textContent = state.statsOpen ? L().statsHide : L().statsShow;
    }
    if (el.statsPanel) el.statsPanel.hidden = !state.statsOpen;
  }

  function toggleStats() {
    state.statsOpen = !state.statsOpen;
    applyStatsButton();
  }

  function isSleepSession(s) {
    var tags = Array.isArray(s.tags) ? s.tags : [];
    for (var i = 0; i < tags.length; i += 1) {
      if (/睡觉|睡眠|sleep/i.test(String(tags[i] || ""))) return true;
    }
    var note = String(s.note || "");
    if (/睡觉|睡眠|午睡|sleep/i.test(note)) return true;
    return false;
  }

  function charCount(text) {
    return String(text || "").replace(/\s+/g, "").length;
  }

  function sessionTitleText(s) {
    var note = String(s.note || "").trim();
    if (!note || note === "未命名" || /^untitled$/i.test(note)) return "";
    return note;
  }

  // 去掉时间块导入塞进 details 的「原类别: …」，以及过短的事件内容回声
  function meaningfulDetails(s) {
    var raw = cleanDetails(s && s.details, s && s.note);
    if (!raw) return "";
    var lines = raw.split(/\n/);
    var kept = [];
    for (var i = 0; i < lines.length; i += 1) {
      var ln = String(lines[i] || "").trim();
      if (!ln) continue;
      if (/^原类别\s*[:：]/.test(ln)) continue;
      kept.push(ln);
    }
    var text = kept.join("\n").trim();
    // 真正写过的详细备注通常更长；短词（吃饭/读书/TownShip）不算
    if (charCount(text) < 12) return "";
    return text;
  }

  function buildContentStats(sessions) {
    var list = sessions || [];
    var words = 0;
    var titleLen = 0;
    var titleN = 0;
    var detailsN = 0;
    var attachN = 0;
    var awakeMins = 0;
    var awakeN = 0;
    var awakeDays = new Map();

    list.forEach(function (s) {
      if (!s || s.deleted) return;
      var title = sessionTitleText(s);
      var details = meaningfulDetails(s);
      words += charCount(title) + charCount(details);
      if (title) {
        titleLen += charCount(title);
        titleN += 1;
      }
      if (details) detailsN += 1;
      var atts = Array.isArray(s.attachments) ? s.attachments : [];
      attachN += atts.length;

      if (isSleepSession(s)) return;
      var mins = Number(s.minutes) || 0;
      if (mins <= 0) return;
      awakeMins += mins;
      awakeN += 1;
      var key = dayKey(s.startedAt || sessionWhen(s));
      if (key) awakeDays.set(key, true);
    });

    return {
      words: words,
      avgTitle: titleN ? Math.round((titleLen / titleN) * 10) / 10 : 0,
      detailsN: detailsN,
      attachN: attachN,
      avgAwake: awakeN ? Math.round((awakeMins / awakeN) * 10) / 10 : 0,
      avgDayAwake: awakeDays.size
        ? Math.round((awakeMins / awakeDays.size) * 10) / 10
        : 0,
    };
  }

  function formatPieces(n) {
    var v = Math.round(Number(n) || 0);
    if (locale === "zh") return v + " 个";
    return String(v);
  }

  function formatChars(n) {
    var v = Math.round((Number(n) || 0) * 10) / 10;
    if (locale !== "zh") return String(Math.round(v));
    if (Math.abs(v - Math.round(v)) < 0.05) return Math.round(v) + " 字";
    return v.toFixed(1) + " 字";
  }

  function formatWanChars(n) {
    var v = Math.round(Number(n) || 0);
    if (locale !== "zh") {
      if (v >= 10000) return (v / 1000).toFixed(1).replace(/\.0$/, "") + "k";
      return String(v);
    }
    if (v >= 10000) return (v / 10000).toFixed(2) + "万字";
    return v + "字";
  }

  function renderStatCells(items) {
    return items
      .map(function (s) {
        return (
          '<div class="stat"><span class="stat-v">' +
          escapeHtml(s[0]) +
          '</span><span class="stat-k">' +
          escapeHtml(s[1]) +
          "</span></div>"
        );
      })
      .join("");
  }

  function renderStats() {
    var sum = state.summary || {};
    var extra = buildContentStats(state.sessions);
    var devices = showPublicDevices() ? (sum.devices || []).slice() : [];
    var total = Number(sum.totalMinutes) || 0;
    var max = devices.reduce(function (m, d) {
      return Math.max(m, Number(d.minutes) || 0);
    }, 0.1);

    var html =
      '<h2 class="panel-title">' +
      escapeHtml(L().statsTitle) +
      "</h2>" +
      '<div class="stat-grid">' +
      renderStatCells([
        [dur(sum.totalMinutes || 0), L().sTotal],
        [String(sum.totalSessions || 0), L().sSessions],
        [dur(extra.avgDayAwake), L().sAvgDay],
        [dur(extra.avgAwake), L().sAvg],
      ]) +
      "</div>" +
      '<div class="stat-grid stat-grid-2">' +
      renderStatCells([
        [formatWanChars(extra.words), L().sWords],
        [formatChars(extra.avgTitle), L().sAvgTitle],
        [formatPieces(extra.detailsN), L().sDetails],
        [formatPieces(extra.attachN), L().sAttachments],
      ]) +
      "</div>";

    if (devices.length) {
      html +=
        '<div class="dev-bar-list">' +
        devices
          .map(function (d) {
            var name = cleanDevice(d.device) || L().brand;
            var mins = Number(d.minutes) || 0;
            var pct = total > 0 ? Math.round((mins / total) * 100) : 0;
            var w = Math.max(4, Math.round((mins / max) * 100));
            return (
              '<div class="dev-bar">' +
              '<span class="nm">' +
              escapeHtml(name) +
              "</span>" +
              '<span class="track"><span class="fill" style="width:' +
              w +
              "%;--c:" +
              escapeHtml(deviceColor(name)) +
              '"></span></span>' +
              '<span class="vl">' +
              escapeHtml(dur(mins)) +
              " · " +
              pct +
              "%" +
              "</span>" +
              "</div>"
            );
          })
          .join("") +
        "</div>";
    }

    el.statsPanel.innerHTML = html;
    applyStatsButton();
  }

  /* ---------------- 渲染：分组（天内顺序可切换） ---------------- */

  function orderedDayList(list) {
    return (list || []).slice().sort(function (a, b) {
      // desc：晚→早（新的在上）；asc：早→晚（旧的在上）
      return dayOrder === "asc"
        ? sessionStartMs(a) - sessionStartMs(b)
        : sessionStartMs(b) - sessionStartMs(a);
    });
  }

  /** 两条记录首尾相接（或重叠）视为连续；允许 2 分钟内的微小缝隙。 */
  var ADJACENT_GAP_MS = 2 * 60 * 1000;

  function sessionsAbut(a, b) {
    var ra = sessionRangeMsForCover(a);
    var rb = sessionRangeMsForCover(b);
    if (!ra || !rb) return false;
    var gap;
    if (ra.to <= rb.from) gap = rb.from - ra.to;
    else if (rb.to <= ra.from) gap = ra.from - rb.to;
    else gap = 0;
    return gap <= ADJACENT_GAP_MS;
  }

  function sortBtnHtml() {
    var asc = dayOrder === "asc";
    return (
      '<button type="button" class="sort-btn" data-sort-toggle="1" aria-label="' +
      escapeHtml(asc ? L().sortAscAria : L().sortDescAria) +
      '" title="' +
      escapeHtml(asc ? L().sortAscAria : L().sortDescAria) +
      '">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      (asc
        ? '<path d="M8 6v12M8 18l-3-3M8 18l3-3M14 6h6M14 12h4M14 18h2" />'
        : '<path d="M8 18V6M8 6l-3 3M8 6l3 3M14 6h6M14 12h4M14 18h2" />') +
      "</svg>" +
      "<span>" +
      escapeHtml(asc ? L().sortAsc : L().sortDesc) +
      "</span></button>"
    );
  }

  function toggleDayOrder() {
    dayOrder = dayOrder === "asc" ? "desc" : "asc";
    writeLS(LS_DAY_ORDER, dayOrder);
    renderDayView(null);
  }

  function groupByDay(sessions) {
    var groups = new Map();
    sessions.forEach(function (s) {
      // 按“开始的那一天”归组，跨夜的记录留在它开始的那天
      var key = dayKey(s.startedAt || sessionWhen(s));
      if (!key) return;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(s);
    });
    // 日期轴：从左到右由旧到新
    var keys = Array.from(groups.keys()).sort();
    return keys.map(function (key) {
      var list = orderedDayList(groups.get(key));
      var total = list.reduce(function (acc, s) {
        return acc + (Number(s.minutes) || 0);
      }, 0);
      return { key: key, list: list, total: total };
    });
  }

  function indexDays(days) {
    var map = {};
    days.forEach(function (d) {
      map[d.key] = d;
    });
    dayIndex = {
      keys: days.map(function (d) {
        return d.key;
      }),
      map: map,
      minKey: days.length ? days[0].key : "",
      maxKey: days.length ? days[days.length - 1].key : "",
    };
  }

  /* ---------------- 单日视图：当前日 / 前后一天 ---------------- */

  function posOf(key) {
    return dayIndex.keys.indexOf(key);
  }

  // delta: -1 = 更早一天，+1 = 更新一天（keys 已按旧→新排列）
  function stepKey(delta) {
    var pos = posOf(state.activeDay);
    if (pos < 0) return "";
    return dayIndex.keys[pos + delta] || "";
  }

  function hasStep(delta) {
    return Boolean(stepKey(delta));
  }

  function dayTitleText(key) {
    if (!key) return "";
    var kp = keyParts(key);
    return L().dayLabel(kp.y, kp.m, kp.d) + " " + L().weekdays[weekdayOf(key)];
  }

  function dayRelLabel(key) {
    var todayKey = dayKey(new Date().toISOString());
    if (key === todayKey) return L().today;
    if (key === shiftedKey(todayKey, -1)) return L().yesterday;
    return "";
  }

  // 日期只留在页面状态里，地址栏保持干净，不写 #day-YYYY-MM-DD
  function clearDayHash() {
    var hash = String(location.hash || "");
    if (hash.indexOf("#day-") !== 0) return;
    try {
      history.replaceState(null, "", location.pathname + location.search);
    } catch (e) {
      location.hash = "";
    }
  }

  function updateHash(_key) {
    clearDayHash();
  }

  /* ---------------- 渲染：日期工具条 ---------------- */

  function renderDayNav(days) {
    el.dayBar.hidden = false;
    syncDayLabel();
    updatePagerState();
    if (!days || !days.length) return;
  }

  function syncDayLabel() {
    if (!el.dayLabel) return;
    var key = state.activeDay;
    if (!key) {
      el.dayLabel.textContent = "—";
      return;
    }
    var kp = keyParts(key);
    var rel = dayRelLabel(key);
    if (rel) {
      el.dayLabel.textContent = rel + " · " + L().chipLabel(kp.m, kp.d);
    } else {
      el.dayLabel.textContent = L().dayBarLabel(
        kp.m,
        kp.d,
        L().weekdaysShort[weekdayOf(key)]
      );
    }
  }

  function goHomeDay() {
    var todayKey = dayKey(new Date().toISOString());
    if (dayIndex.map[todayKey]) {
      goToDay(todayKey, { enter: null });
      return;
    }
    if (dayIndex.maxKey) goToDay(dayIndex.maxKey, { enter: null });
  }

  /* ---------------- 渲染：单条记录 ---------------- */

  function renderAttachments(s) {
    var list = Array.isArray(s.attachments) ? s.attachments : [];
    if (!list.length) return "";
    var imgs = [];
    var files = [];
    list.forEach(function (att) {
      var name = att.name || "file";
      var url =
        "/api/public/" +
        encodeURIComponent(state.username) +
        "/attachments/" +
        encodeURIComponent(att.sha256) +
        "?name=" +
        encodeURIComponent(name);
      var isImg =
        /^image\//.test(String(att.mime || "")) || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(name);
      if (isImg) {
        imgs.push(
          '<button type="button" class="attach" data-lightbox-src="' +
            escapeHtml(url) +
            '" data-lightbox-alt="' +
            escapeHtml(name) +
            '" aria-label="' +
            escapeHtml(name) +
            '"><img src="' +
            escapeHtml(url) +
            '" alt="' +
            escapeHtml(name) +
            '" loading="lazy" decoding="async" /></button>'
        );
      } else {
        files.push(
          '<a class="attach-file" href="' +
            escapeHtml(url) +
            '" target="_blank" rel="noopener">' +
            escapeHtml(name) +
            "</a>"
        );
      }
    });
    var html = "";
    if (imgs.length) {
      html +=
        '<div class="attach-grid' + (imgs.length > 1 ? " multi" : "") + '">' + imgs.join("") + "</div>";
    }
    if (files.length) html += '<div class="entry-chips">' + files.join("") + "</div>";
    return html;
  }

  function renderEntry(s, opts) {
    opts = opts || {};
    var startIso = s.startedAt || sessionWhen(s);
    var endIso = s.endedAt || sessionWhen(s);
    var t1 = clock(startIso);
    var t2 = clock(endIso);
    var crossDay = Boolean(t1 && t2) && dayKey(startIso) !== dayKey(endIso);
    var note = String(s.note || "").trim();
    if (!note || note === "未命名" || /^untitled$/i.test(note)) note = L().untitled;
    var details = cleanDetails(s.details, s.note);
    var dev = showPublicDevices() ? cleanDevice(s.device) : "";
    var imgCount = (s.attachments || []).filter(function (a) {
      return /^image\//.test(String(a.mime || "")) || /\.(png|jpe?g|gif|webp|bmp)$/i.test(String(a.name || ""));
    }).length;

    // 时间列只强调开始时刻；结束由时长徽标表达，避免相邻条目重复写边界时间造成「断层空白感」
    var timeHtml = '<span class="t1">' + escapeHtml(t1) + "</span>";
    if (crossDay) {
      timeHtml += '<span class="t2">' + escapeHtml(L().since) + "</span>";
    }

    var chips = "";
    if (crossDay) chips += '<span class="chip plain">' + escapeHtml(L().overnight) + "</span>";
    if (dev) {
      chips +=
        '<span class="chip"><i class="dot" style="--c:' +
        escapeHtml(deviceColor(dev)) +
        '"></i>' +
        escapeHtml(dev) +
        "</span>";
    }
    if (imgCount > 0) chips += '<span class="chip plain">' + escapeHtml(L().images(imgCount)) + "</span>";
    var tags = Array.isArray(s.tags) ? s.tags : [];
    for (var ti = 0; ti < tags.length; ti += 1) {
      var tagText = String(tags[ti] || "").trim();
      if (!tagText) continue;
      chips += '<span class="chip plain">#' + escapeHtml(tagText) + "</span>";
    }

    var longDetails = details.length > 110 || (details.match(/\n/g) || []).length > 2;
    var cls = "entry";
    if (opts.joinPrev) cls += " entry--join-prev";
    if (opts.joinNext) cls += " entry--join-next";

    return (
      '<li class="' +
      cls +
      '">' +
      '<div class="entry-time">' +
      timeHtml +
      "</div>" +
      '<div class="entry-body">' +
      // 时长徽标：贴在这一条头部右侧（和左侧时间同一行的右端），浮动排版让长备注自然绕开
      '<span class="entry-dur">' +
      escapeHtml(dur(s.minutes)) +
      "</span>" +
      '<p class="entry-note' +
      (note === L().untitled ? " stale" : "") +
      '">' +
      escapeHtml(note) +
      "</p>" +
      (details
        ? '<p class="entry-details' +
          (longDetails ? " clamp" : "") +
          '">' +
          escapeHtml(details) +
          "</p>" +
          (longDetails
            ? '<button type="button" class="more-btn" data-more="1">' + escapeHtml(L().expand) + "</button>"
            : "")
        : "") +
      (chips ? '<div class="entry-chips">' + chips + "</div>" : "") +
      renderAttachments(s) +
      "</div></li>"
    );
  }

  /* ---------------- 渲染：单日卡片 ---------------- */

  function dayCardHtml(day) {
    var kp = keyParts(day.key);
    var rel = dayRelLabel(day.key);
    var week = L().weekdays[weekdayOf(day.key)];
    var list = orderedDayList(day.list);
    var sumText = L().daySum(list.length, durHours(day.total));

    return (
      '<section class="day" id="day-' +
      escapeHtml(day.key) +
      '" data-day="' +
      escapeHtml(day.key) +
      '">' +
      '<header class="day-head">' +
      '<span class="day-date">' +
      escapeHtml(L().dayLabel(kp.y, kp.m, kp.d)) +
      "</span>" +
      '<span class="day-week">' +
      escapeHtml(week) +
      "</span>" +
      (rel ? '<span class="day-rel">' + escapeHtml(rel) + "</span>" : "") +
      '<div class="day-meta">' +
      '<span class="day-sum">' +
      escapeHtml(sumText) +
      "</span>" +
      sortBtnHtml() +
      "</div>" +
      coverBarHtml(day) +
      "</header>" +
      '<ol class="entries">' +
      list
        .map(function (s, i) {
          return renderEntry(s, {
            joinPrev: i > 0 && sessionsAbut(list[i - 1], s),
            joinNext: i < list.length - 1 && sessionsAbut(s, list[i + 1]),
          });
        })
        .join("") +
      "</ol>" +
      "</section>"
    );
  }

  function setupClamps() {
    el.timeline.querySelectorAll(".entry-details.clamp").forEach(function (p) {
      if (p.scrollHeight - p.clientHeight > 4) return;
      // 内容其实放得下：不必展开
      p.classList.remove("clamp");
      var btn = p.nextElementSibling;
      if (btn && btn.classList.contains("more-btn")) btn.remove();
    });
  }

  function renderDayView(enterDir) {
    var day = dayIndex.map[state.activeDay];
    if (!day) {
      el.dayStage.innerHTML = "";
      return;
    }
    el.dayStage.innerHTML = dayCardHtml(day);

    var card = el.dayStage.firstElementChild;
    if (card && enterDir && motionOK()) {
      var name = enterDir === "right" ? "dayFromRight" : "dayFromLeft";
      card.style.animation = name + " 0.26s cubic-bezier(0.22, 0.8, 0.3, 1) both";
      card.addEventListener(
        "animationend",
        function () {
          card.style.animation = "";
        },
        { once: true }
      );
    }
    setupClamps();
    syncCalendarButton();
    updateSwipeHint();
  }

  function updateSwipeHint() {
    // Swipe still works; the bottom hint text is intentionally removed.
  }

  function setActiveDay(key) {
    if (!key) return;
    state.activeDay = key;
    dayFingerprint = fingerprintSessions(sessionsForDay(state.sessions, key));
    syncCalendarButton();
  }

  function syncCalendarButton() {
    if (el.dayLabelBtn) {
      el.dayLabelBtn.setAttribute(
        "aria-label",
        state.activeDay
          ? L().calBtnLabel(keyParts(state.activeDay).m, keyParts(state.activeDay).d)
          : L().calBtnIdle
      );
      el.dayLabelBtn.title = L().calBtnIdle;
    }
    if (el.homeDayBtn) {
      el.homeDayBtn.setAttribute("aria-label", L().homeDay);
      el.homeDayBtn.title = L().homeDay;
    }
    syncDayLabel();
    updatePagerState();
  }

  function updatePagerState() {
    var older = stepKey(-1);
    var newer = stepKey(1);
    if (el.prevDayBtn) {
      el.prevDayBtn.disabled = !older;
      el.prevDayBtn.setAttribute(
        "aria-label",
        older ? L().prevDay + " · " + dayTitleText(older) : L().oldestHint
      );
      el.prevDayBtn.title = older ? dayTitleText(older) : L().oldestHint;
    }
    if (el.nextDayBtn) {
      el.nextDayBtn.disabled = !newer;
      el.nextDayBtn.setAttribute(
        "aria-label",
        newer ? L().nextDay + " · " + dayTitleText(newer) : L().newestHint
      );
      el.nextDayBtn.title = newer ? dayTitleText(newer) : L().newestHint;
    }
  }

  function stickyOffset() {
    var bar = el.dayBar;
    if (!bar || bar.hidden) return 70;
    var r = bar.getBoundingClientRect();
    var top = parseFloat(window.getComputedStyle(bar).top) || 0;
    return (r.height || 0) + top + 8;
  }

  // 用户往下滚到很深时切天：把新一天的开头拉回到吸顶条下面；本来就在上面就不动
  function pullToCardTop() {
    var stage = el.dayStage;
    if (!stage) return;
    var target = stage.getBoundingClientRect().top + window.pageYOffset - stickyOffset();
    target = Math.max(0, Math.round(target));
    if (window.pageYOffset <= target + 1) return;
    var root = document.documentElement;
    var prevBehavior = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    try {
      window.scrollTo(0, target);
    } catch (e) {}
    root.style.scrollBehavior = prevBehavior;
  }

  /**
   * 切到某一天。
   * opts.enter: "left"（从左侧进场 = 更早一天）
   *             "right"（从右侧进场 = 更新一天）
   *             省略则按目标与当前日的先后自动判断；日历/胶囊直达用 null 不加动画
   */
  function goToDay(key, opts) {
    opts = opts || {};
    if (!key || !dayIndex.map[key]) return false;
    var prevPos = posOf(state.activeDay);
    var nextPos = posOf(key);
    if (nextPos < 0) return false;

    var enter = opts.enter;
    if (enter === undefined) {
      if (prevPos < 0 || nextPos === prevPos) enter = null;
      // 日期条左旧右新：更早一天从左进，更新一天从右进
      else enter = nextPos < prevPos ? "left" : "right";
    }

    state.activeDay = key;
    renderDayView(enter);
    setActiveDay(key);
    updateHash(key);
    if (!opts.keepScroll) pullToCardTop();
    return true;
  }

  function stepDay(delta) {
    var key = stepKey(delta);
    if (!key) return false;
    return goToDay(key, { enter: delta < 0 ? "left" : "right" });
  }

  function renderTimeline() {
    var days = groupByDay(state.sessions);
    state.days = days;
    indexDays(days);

    if (!days.length) {
      // 没记录时也保留日期条，方便打开统计
      state.activeDay = "";
      renderDayNav([]);
      el.dayStage.innerHTML =
        '<div class="empty-state"><h2>' +
        escapeHtml((state.profile && (state.profile.publicTitle || state.profile.displayName)) || L().brand) +
        "</h2><p>" +
        escapeHtml(L().empty) +
        "</p></div>";
      updateSwipeHint();
      return;
    }

    renderDayNav(days);

    // 默认停在最新的一天；旧链接若带 #day-YYYY-MM-DD，只用来定位一次并立刻清掉
    var wanted = state.activeDay && dayIndex.map[state.activeDay] ? state.activeDay : "";
    if (!wanted) {
      var hs = String(location.hash || "");
      if (hs.indexOf("#day-") === 0 && dayIndex.map[hs.slice(5)]) wanted = hs.slice(5);
    }
    if (!wanted) wanted = dayIndex.maxKey || dayIndex.keys[dayIndex.keys.length - 1];

    state.activeDay = wanted;
    renderDayView(null);
    setActiveDay(wanted);
    clearDayHash();
  }

  /* ---------------- 日历 ---------------- */

  function calendarBounds() {
    var minKey = dayIndex.minKey;
    var maxKey = dayIndex.maxKey;
    var todayKey = dayKey(new Date().toISOString());
    if (!maxKey || todayKey > maxKey) maxKey = todayKey;
    if (!minKey) minKey = maxKey;
    return { minKey: minKey, maxKey: maxKey };
  }

  function renderCalendar() {
    var week = L().calWeek;
    el.calWeek.innerHTML = week
      .map(function (w) {
        return "<span>" + escapeHtml(w) + "</span>";
      })
      .join("");

    var y = cal.y;
    var m = cal.m;
    el.calTitle.textContent = L().calMonth(y, m);
    el.calPrev.setAttribute("aria-label", L().calPrev);
    el.calNext.setAttribute("aria-label", L().calNext);
    el.calLegend.textContent = L().calLegend;
    el.calToday.textContent = L().calToday;
    el.calHint.textContent = L().calHint;

    var b = calendarBounds();
    var bp = keyParts(b.minKey);
    var ep = keyParts(b.maxKey);
    var cur = monthIndex(y, m);
    el.calPrev.disabled = cur <= monthIndex(bp.y, bp.m);
    el.calNext.disabled = cur >= monthIndex(ep.y, ep.m);

    var firstDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    var totalDays = new Date(Date.UTC(y, m, 0)).getUTCDate();
    var todayKey = dayKey(new Date().toISOString());

    var cells = [];
    for (var i = 0; i < firstDow; i++) {
      cells.push('<span class="cal-cell blank" aria-hidden="true"></span>');
    }
    for (var d = 1; d <= totalDays; d++) {
      var key = keyOf(y, m, d);
      var day = dayIndex.map[key];
      var has = Boolean(day);
      var cls = "cal-cell";
      if (has) cls += " has";
      if (key === todayKey) cls += " today";
      if (key === state.activeDay) cls += " active";
      var label =
        L().dayLabel(y, m, d) +
        " " +
        L().weekdays[weekdayOf(key)] +
        " · " +
        (has ? L().records(day.list.length) : L().noRecords);
      cells.push(
        '<button type="button" class="' +
          cls +
          '" data-day="' +
          key +
          '" aria-label="' +
          escapeHtml(label) +
          '"' +
          (has ? "" : " disabled") +
          (key === state.activeDay ? ' aria-current="date"' : "") +
          '><span class="cal-num">' +
          d +
          "</span></button>"
      );
    }
    el.calGrid.innerHTML = cells.join("");
  }

  function openCalendar() {
    if (!dayIndex.keys.length) return;
    var base = state.activeDay || dayIndex.keys[0];
    var kp = keyParts(base);
    cal.y = kp.y;
    cal.m = kp.m;
    cal.open = true;
    el.calSheet.hidden = false;
    document.body.classList.add("sheet-open");
    if (el.dayLabelBtn) el.dayLabelBtn.setAttribute("aria-expanded", "true");
    renderCalendar();
    var target = el.calGrid.querySelector(".cal-cell.active") || el.calGrid.querySelector(".cal-cell.has");
    if (target && target.focus) {
      try {
        target.focus({ preventScroll: true });
      } catch (e) {}
    }
  }

  function closeCalendar(silent) {
    if (!cal.open) {
      el.calSheet.hidden = true;
      return;
    }
    cal.open = false;
    el.calSheet.hidden = true;
    document.body.classList.remove("sheet-open");
    if (el.dayLabelBtn) el.dayLabelBtn.setAttribute("aria-expanded", "false");
    if (!silent && el.dayLabelBtn && el.dayLabelBtn.focus) {
      try {
        el.dayLabelBtn.focus({ preventScroll: true });
      } catch (e) {}
    }
  }

  function shiftMonth(delta) {
    var mi = monthIndex(cal.y, cal.m) + delta;
    cal.y = Math.floor(mi / 12);
    cal.m = (mi % 12) + 1;
    renderCalendar();
  }

  /* ---------------- 年度节奏 ---------------- */

  function syncRhythmLabels() {
    if (el.rhythmBtnLabel) el.rhythmBtnLabel.textContent = L().rhythmBtn;
    if (el.rhythmPrev) el.rhythmPrev.setAttribute("aria-label", L().rhythmPrev);
    if (el.rhythmNext) el.rhythmNext.setAttribute("aria-label", L().rhythmNext);
  }

  function renderRhythm() {
    if (!el.rhythmHeat || !el.rhythmYear) return;
    syncRhythmLabels();
    var y = rhythm.y;
    el.rhythmYear.textContent = L().rhythmYearLabel(y);

    var b = calendarBounds();
    var minY = Number(String(b.minKey || "").slice(0, 4)) || y;
    var maxY = Number(String(b.maxKey || "").slice(0, 4)) || y;
    if (el.rhythmPrev) el.rhythmPrev.disabled = y <= minY;
    if (el.rhythmNext) el.rhythmNext.disabled = y >= maxY;

    var todayKey = dayKey(new Date().toISOString());
    var jan1 = new Date(y, 0, 1);
    var start = mondayOfLocal(jan1);
    var dows = L().rhythmDows || [];
    var html =
      '<div class="pub-year-dows">' +
      dows
        .map(function (d) {
          return "<span>" + escapeHtml(d) + "</span>";
        })
        .join("") +
      '</div><div class="pub-year-grid">';

    var cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    var guard = 0;
    var cellCount = 0;
    var recorded = 0;
    while (guard++ < 400) {
      var key = localDayKey(cursor);
      var inYear = cursor.getFullYear() === y;
      var future = key > todayKey;
      var day = inYear ? dayIndex.map[key] : null;
      var mins = day ? Number(day.total) || 0 : 0;
      var level = inYear && !future ? heatLevel(mins) : 0;
      var has = Boolean(day);
      if (has) recorded += 1;
      cellCount += 1;
      var cls = "pub-heat-cell";
      if (!inYear || future) cls += " is-muted";
      if (has) cls += " has";
      if (key === state.activeDay) cls += " is-active";
      var tip =
        key +
        (has
          ? " · " + L().records(day.list.length) + " · " + dur(mins)
          : " · " + L().noRecords);
      html +=
        '<button type="button" class="' +
        cls +
        '" data-day="' +
        key +
        '" data-level="' +
        level +
        '" title="' +
        escapeHtml(tip) +
        '" aria-label="' +
        escapeHtml(tip) +
        '"' +
        (has ? "" : " disabled") +
        (key === state.activeDay ? ' aria-current="date"' : "") +
        "></button>";

      cursor = addLocalDays(cursor, 1);
      if (cursor.getFullYear() > y && (cursor.getDay() + 6) % 7 === 0) break;
    }
    html += "</div>";
    el.rhythmHeat.innerHTML = html;
    el.rhythmHeat.style.setProperty(
      "--cols",
      String(Math.max(1, Math.ceil(cellCount / 7)))
    );
    if (el.rhythmMeta) el.rhythmMeta.textContent = L().rhythmDays(recorded);
  }

  function openRhythm() {
    if (!dayIndex.keys.length || !el.rhythmPanel) return;
    var base = state.activeDay || dayIndex.maxKey || dayIndex.keys[0];
    rhythm.y = Number(String(base).slice(0, 4)) || new Date().getFullYear();
    rhythm.open = true;
    el.rhythmPanel.hidden = false;
    if (el.rhythmBtn) el.rhythmBtn.setAttribute("aria-expanded", "true");
    renderRhythm();
  }

  function closeRhythm() {
    if (!el.rhythmPanel) return;
    rhythm.open = false;
    el.rhythmPanel.hidden = true;
    if (el.rhythmBtn) el.rhythmBtn.setAttribute("aria-expanded", "false");
  }

  function shiftRhythmYear(delta) {
    rhythm.y += delta;
    renderRhythm();
  }

  /* ---------------- 状态 ---------------- */

  function renderStatus() {
    el.hero.setAttribute("aria-busy", "false");
    if (el.heroAvatar) el.heroAvatar.hidden = true;
    if (state.status === "notfound") {
      document.title = L().notFoundTitle + " · TickNote";
      el.title.textContent = L().notFoundTitle;
      if (el.bio) {
        el.bio.hidden = false;
        el.bio.textContent = L().notFoundBody;
      }
      if (el.heroNote) {
        el.heroNote.hidden = true;
        el.heroNote.textContent = "";
      }
      el.hero.classList.add("bad");
      el.dayBar.hidden = true;
      state.statsOpen = false;
      el.statsPanel.innerHTML = "";
      applyStatsButton();
      el.dayStage.innerHTML = "";
      el.footNote.textContent = "";
      closeCalendar(true);
    } else if (state.status === "error") {
      document.title = L().errorTitle + " · TickNote";
      el.title.textContent = L().errorTitle;
      if (el.bio) {
        el.bio.hidden = false;
        el.bio.textContent = L().errorBody;
      }
      if (el.heroNote) {
        el.heroNote.hidden = true;
        el.heroNote.textContent = "";
      }
      el.hero.classList.add("bad");
      el.dayBar.hidden = true;
      state.statsOpen = false;
      el.statsPanel.innerHTML = "";
      applyStatsButton();
      el.dayStage.innerHTML =
        '<div class="error-state"><p>' +
        escapeHtml(L().errorBody) +
        '</p><button type="button" class="retry-btn" id="retryBtn">' +
        escapeHtml(L().retry) +
        "</button></div>";
      var btn = document.getElementById("retryBtn");
      if (btn) btn.addEventListener("click", load);
      closeCalendar(true);
    }
  }

  function renderFooter() {
    if (state.status !== "ok") return;
    el.footNote.innerHTML = L().footNoteHtml;
  }

  /* ---------------- 加载 ---------------- */

  function request(path) {
    return fetch(path, {
      headers: {
        Accept: "application/json",
        "X-TickNote-Locale": locale,
        "Accept-Language": locale === "zh" ? "zh-CN,zh;q=0.9" : "en",
      },
      credentials: "omit",
    }).then(function (res) {
      if (res.status === 404) {
        var err = new Error("notfound");
        err.code = 404;
        throw err;
      }
      if (!res.ok) throw new Error("http " + res.status);
      return res.json();
    });
  }

  function renderAll() {
    renderHero();
    renderTimeline();
    renderStats();
    renderFooter();
    if (cal.open) renderCalendar();
    if (rhythm.open) renderRhythm();
    syncRhythmLabels();
  }

  function fingerprintSessions(list) {
    return (list || [])
      .map(function (s) {
        return [
          s.id || "",
          s.updatedAt || "",
          s.note || "",
          String(s.details || "").length,
          s.minutes || 0,
          Array.isArray(s.attachments) ? s.attachments.length : 0,
        ].join("|");
      })
      .sort()
      .join(";");
  }

  function sessionsForDay(list, key) {
    return (list || []).filter(function (s) {
      return dayKey(s.startedAt || sessionWhen(s)) === key;
    });
  }

  function applyPayload(data, opts) {
    opts = opts || {};
    state.payload = data;
    state.profile = data.profile || state.profile || {};
    if (data.summary) state.summary = data.summary;
    var incoming = (data.sessions || []).filter(function (s) {
      return s && !s.deleted;
    });
    if (opts.dayOnly && opts.day) {
      var others = state.sessions.filter(function (s) {
        return dayKey(s.startedAt || sessionWhen(s)) !== opts.day;
      });
      state.sessions = others.concat(incoming);
    } else {
      state.sessions = incoming;
    }
    state.status = "ok";
    dayFingerprint = fingerprintSessions(
      sessionsForDay(state.sessions, state.activeDay || opts.day || "")
    );
  }

  function load() {
    var username = usernameFromPath();
    state.username = username;
    if (!username) {
      state.status = "notfound";
      renderStatus();
      return;
    }
    request("/api/public/" + encodeURIComponent(username))
      .then(function (data) {
        applyPayload(data);
        renderAll();
        startRealtime();
      })
      .catch(function (err) {
        state.status = err && err.code === 404 ? "notfound" : "error";
        renderStatus();
      });
  }

  function pollSelectedDay() {
    if (pollInFlight || state.status !== "ok") return;
    if (document.hidden) return;
    var username = state.username || usernameFromPath();
    var day = state.activeDay;
    if (!username || !day) return;
    pollInFlight = true;
    request(
      "/api/public/" +
        encodeURIComponent(username) +
        "?day=" +
        encodeURIComponent(day)
    )
      .then(function (data) {
        var incoming = (data.sessions || []).filter(function (s) {
          return s && !s.deleted;
        });
        var nextFp = fingerprintSessions(incoming);
        if (nextFp === dayFingerprint) {
          if (data.summary) state.summary = data.summary;
          return;
        }
        var keepDay = state.activeDay;
        applyPayload(data, { dayOnly: true, day: day });
        state.activeDay = keepDay;
        renderAll();
      })
      .catch(function () {
        // 静默失败，下一轮再试
      })
      .then(function () {
        pollInFlight = false;
      });
  }

  function stopFallbackPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function startFallbackPolling() {
    stopFallbackPolling();
    pollTimer = setInterval(pollSelectedDay, FALLBACK_POLL_MS);
  }

  function stopSse() {
    sseWanted = false;
    if (sseSource) {
      try {
        sseSource.close();
      } catch (_e) {
        /* ignore */
      }
      sseSource = null;
    }
  }

  function connectSse() {
    if (typeof EventSource === "undefined") return;
    if (document.hidden || state.status !== "ok") return;
    var username = state.username || usernameFromPath();
    if (!username) return;

    sseWanted = true;
    if (sseSource) {
      try {
        sseSource.close();
      } catch (_e) {
        /* ignore */
      }
      sseSource = null;
    }

    var url =
      "/api/public/" + encodeURIComponent(username) + "/events";
    var es = new EventSource(url);
    sseSource = es;

    es.addEventListener("sessions", function () {
      if (!sseWanted || document.hidden) return;
      pollSelectedDay();
    });

    es.onerror = function () {
      // Browser auto-reconnects; keep fallback polling as safety net.
      if (!sseWanted) return;
      if (es.readyState === EventSource.CLOSED) {
        sseSource = null;
      }
    };
  }

  function startRealtime() {
    startFallbackPolling();
    connectSse();
  }

  function pauseRealtime() {
    stopSse();
    stopFallbackPolling();
  }

  function resumeRealtime() {
    if (state.status !== "ok") return;
    pollSelectedDay();
    startRealtime();
  }

  /* ---------------- 语言 / 主题交互 ---------------- */

  function paintTheme() {
    var explicit = document.documentElement.dataset.theme;
    var dark =
      explicit === "dark" ||
      (!explicit && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    if (el.themeColor) el.themeColor.setAttribute("content", dark ? "#121110" : "#f7f5f2");
    if (el.themeBtn) el.themeBtn.setAttribute("aria-pressed", dark ? "true" : "false");
  }

  function initTheme() {
    paintTheme();
    if (el.themeBtn) {
      el.themeBtn.addEventListener("click", function () {
        var explicit = document.documentElement.dataset.theme;
        var dark =
          explicit === "dark" ||
          (!explicit && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
        var next = dark ? "light" : "dark";
        document.documentElement.dataset.theme = next;
        writeLS(LS_THEME, next);
        paintTheme();
      });
    }
    if (window.matchMedia) {
      var mq = window.matchMedia("(prefers-color-scheme: dark)");
      var onChange = function () {
        if (!document.documentElement.dataset.theme) paintTheme();
      };
      if (mq.addEventListener) mq.addEventListener("change", onChange);
    }
  }

  function applyLangButton() {
    if (!el.langBtn) return;
    el.langBtn.textContent = L().langBtn;
    el.langBtn.setAttribute("aria-label", L().langAria);
    el.langBtn.setAttribute("lang", locale === "zh" ? "en" : "zh-CN");
  }

  function initLang() {
    applyLangButton();
    if (el.langBtn) {
      el.langBtn.addEventListener("click", function () {
        locale = locale === "zh" ? "en" : "zh";
        writeLS(LS_LANG, locale);
        document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
        applyLangButton();
        if (state.status === "ok") {
          renderAll();
        } else {
          renderStatus();
        }
        syncCalendarButton();
      });
    }
  }

  /* ============================================================
     左右滑切换天
     - 触摸和鼠标共用同一套手势逻辑
     - 只在“水平位移明显大于垂直位移”时才接管，平时上下滚完全不受影响
     - 日期条左旧右新：左滑 = 更新一天，右滑 = 更早一天
       （与 ‹ › 按钮、← → 键同一方向：左←旧，右→新）
     ============================================================ */

  var swipe = {
    active: false,
    source: "", // touch | mouse
    x0: 0,
    y0: 0,
    dx: 0,
    dy: 0,
    axis: "", // "" | "x" | "y"
    card: null,
    moved: false,
  };
  var suppressClickUntil = 0;
  var SWAP_DIST = 48; // 最小触发位移（px）
  var SWAP_RATIO = 1.4; // |dx| 必须大于 |dy| 的这个倍数

  function swipeCard() {
    return el.dayStage ? el.dayStage.querySelector(".day") : null;
  }

  function resetCardStyle(card, animate) {
    if (!card) return;
    card.style.transition = animate
      ? "transform 0.22s cubic-bezier(0.2, 0.8, 0.3, 1), opacity 0.22s ease"
      : "";
    card.style.transform = "";
    card.style.opacity = "";
    if (!animate) card.style.transition = "";
    card.classList.remove("is-dragging");
  }

  function swipeStart(x, y, source) {
    if (cal.open) return;
    var card = swipeCard();
    if (!card) return;
    swipe.active = true;
    swipe.source = source;
    swipe.x0 = x;
    swipe.y0 = y;
    swipe.dx = 0;
    swipe.dy = 0;
    swipe.axis = "";
    swipe.moved = false;
    swipe.card = card;
  }

  function swipeMove(x, y, ev) {
    if (!swipe.active) return;
    var dx = x - swipe.x0;
    var dy = y - swipe.y0;
    swipe.dx = dx;
    swipe.dy = dy;

    if (!swipe.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      swipe.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? "x" : "y";
      if (swipe.axis === "x") {
        swipe.card.classList.add("is-dragging");
        swipe.card.style.transition = "none";
        if (swipe.source === "mouse") {
          try {
            window.getSelection().removeAllRanges();
          } catch (e) {}
        }
      }
    }
    if (swipe.axis !== "x") return;

    // 水平方向归我们（触摸时靠这一步挡住浏览器自己的手势）
    if (ev && ev.cancelable) ev.preventDefault();
    swipe.moved = true;

    // 左拖卡片 → 准备切到更新一天（日期条右侧）
    var canGo = hasStep(dx < 0 ? 1 : -1);
    var damp = canGo ? 0.55 : 0.22; // 到头了就给点阻尼，别拉飞
    var shift = dx * damp;
    swipe.card.style.transform = "translate3d(" + shift.toFixed(1) + "px,0,0)";
    swipe.card.style.opacity = String(Math.max(0.55, 1 - Math.abs(shift) / 720));
  }

  function swipeEnd() {
    if (!swipe.active) return;
    var card = swipe.card;
    var dx = swipe.dx;
    var dy = swipe.dy;
    var axis = swipe.axis;
    var moved = swipe.moved;
    swipe.active = false;
    swipe.card = null;

    if (axis !== "x" || !card) {
      if (axis === "x") resetCardStyle(card, true);
      return;
    }

    var big = Math.abs(dx) >= SWAP_DIST && Math.abs(dx) > Math.abs(dy) * SWAP_RATIO;
    // 左滑 = 更新一天（与日期条右方向一致），右滑 = 更早一天
    var delta = dx < 0 ? 1 : -1;
    var target = stepKey(delta);

    if (big && target) {
      // 划走了：卡片顺势滑出，再从另一侧滑进新的一天
      var out = (dx < 0 ? -1 : 1) * Math.min(window.innerWidth, 520) * 0.62;
      card.style.transition = "transform 0.17s ease-out, opacity 0.17s ease-out";
      card.style.transform = "translate3d(" + out.toFixed(1) + "px,0,0)";
      card.style.opacity = "0.15";
      var fromKey = state.activeDay;
      setTimeout(function () {
        // 往更新一天从右侧进，往更早一天从左侧进
        if (state.activeDay === fromKey) {
          goToDay(target, { enter: dx < 0 ? "right" : "left" });
        }
      }, 150);
      suppressClickUntil = Date.now() + 420;
      return;
    }

    // 没到阈值（或者已经到头）：弹回原位
    resetCardStyle(card, true);
    suppressClickUntil = moved ? Date.now() + 260 : 0;
  }

  function onTouchStart(e) {
    if (e.touches.length !== 1) return;
    swipeStart(e.touches[0].clientX, e.touches[0].clientY, "touch");
  }

  function onTouchMove(e) {
    if (!swipe.active || swipe.source !== "touch" || e.touches.length !== 1) return;
    swipeMove(e.touches[0].clientX, e.touches[0].clientY, e);
  }

  function onTouchEnd() {
    if (!swipe.active || swipe.source !== "touch") return;
    swipeEnd();
  }

  function onMouseDown(e) {
    if (e.button !== 0) return;
    swipeStart(e.clientX, e.clientY, "mouse");
  }

  function onMouseMove(e) {
    if (!swipe.active || swipe.source !== "mouse") return;
    swipeMove(e.clientX, e.clientY, e);
  }

  function onMouseUp(e) {
    if (!swipe.active || swipe.source !== "mouse") return;
    swipeEnd();
  }

  /* ---------------- 交互：统计 / 日历 / 日期快捷 ---------------- */

  if (el.statsToggle) {
    el.statsToggle.addEventListener("click", toggleStats);
  }

  if (el.dayLabelBtn) {
    el.dayLabelBtn.addEventListener("click", function () {
      if (cal.open) closeCalendar();
      else openCalendar();
    });
  }

  if (el.rhythmBtn) {
    el.rhythmBtn.addEventListener("click", function () {
      if (rhythm.open) closeRhythm();
      else openRhythm();
    });
  }

  if (el.homeDayBtn) {
    el.homeDayBtn.addEventListener("click", function () {
      goHomeDay();
    });
  }
  if (el.prevDayBtn) {
    el.prevDayBtn.addEventListener("click", function () {
      stepDay(-1);
    });
  }
  if (el.nextDayBtn) {
    el.nextDayBtn.addEventListener("click", function () {
      stepDay(1);
    });
  }

  if (el.calScrim) el.calScrim.addEventListener("click", function () { closeCalendar(); });
  if (el.calPrev) el.calPrev.addEventListener("click", function () { shiftMonth(-1); });
  if (el.calNext) el.calNext.addEventListener("click", function () { shiftMonth(1); });

  if (el.rhythmPrev) el.rhythmPrev.addEventListener("click", function () { shiftRhythmYear(-1); });
  if (el.rhythmNext) el.rhythmNext.addEventListener("click", function () { shiftRhythmYear(1); });
  if (el.rhythmHeat) {
    el.rhythmHeat.addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest("[data-day]") : null;
      if (!btn || btn.disabled) return;
      var key = btn.getAttribute("data-day");
      if (!key || !dayIndex.map[key]) return;
      goToDay(key, { enter: null });
      renderRhythm();
    });
  }

  if (el.calToday) {
    el.calToday.addEventListener("click", function () {
      var todayKey = dayKey(new Date().toISOString());
      if (dayIndex.map[todayKey]) {
        closeCalendar();
        goToDay(todayKey, { enter: null });
        return;
      }
      var kp = keyParts(todayKey);
      cal.y = kp.y;
      cal.m = kp.m;
      renderCalendar();
    });
  }

  if (el.calGrid) {
    el.calGrid.addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest(".cal-cell") : null;
      if (!btn || btn.disabled) return;
      var key = btn.getAttribute("data-day");
      if (!key) return;
      closeCalendar();
      goToDay(key, { enter: null });
    });
  }

  var lightbox = { open: false, items: [], index: 0 };

  function syncLightboxNav() {
    var multi = lightbox.items.length > 1;
    if (el.lightboxPrev) el.lightboxPrev.hidden = !multi;
    if (el.lightboxNext) el.lightboxNext.hidden = !multi;
  }

  function paintLightbox() {
    var item = lightbox.items[lightbox.index];
    if (!item || !el.lightboxImg) return;
    el.lightboxImg.src = item.src;
    el.lightboxImg.alt = item.alt || "";
    if (el.lightboxCap) {
      var label = item.alt || "";
      if (lightbox.items.length > 1) {
        label =
          lightbox.index +
          1 +
          " / " +
          lightbox.items.length +
          (label ? " · " + label : "");
      }
      el.lightboxCap.textContent = label;
      el.lightboxCap.hidden = !label;
    }
    syncLightboxNav();
  }

  function openLightboxFrom(btn) {
    if (!el.lightbox || !btn) return;
    var grid = btn.closest(".attach-grid");
    var nodes = grid
      ? grid.querySelectorAll("[data-lightbox-src]")
      : [btn];
    var items = [];
    var index = 0;
    for (var i = 0; i < nodes.length; i += 1) {
      var src = nodes[i].getAttribute("data-lightbox-src");
      if (!src) continue;
      if (nodes[i] === btn) index = items.length;
      items.push({
        src: src,
        alt: nodes[i].getAttribute("data-lightbox-alt") || "",
      });
    }
    if (!items.length) return;
    lightbox.open = true;
    lightbox.items = items;
    lightbox.index = index;
    el.lightbox.hidden = false;
    document.body.classList.add("sheet-open");
    paintLightbox();
    if (el.lightboxClose && el.lightboxClose.focus) {
      try {
        el.lightboxClose.focus({ preventScroll: true });
      } catch (err) {}
    }
  }

  function closeLightbox() {
    if (!lightbox.open) {
      if (el.lightbox) el.lightbox.hidden = true;
      return;
    }
    lightbox.open = false;
    lightbox.items = [];
    lightbox.index = 0;
    if (el.lightbox) el.lightbox.hidden = true;
    if (el.lightboxImg) {
      el.lightboxImg.removeAttribute("src");
      el.lightboxImg.alt = "";
    }
    document.body.classList.remove("sheet-open");
  }

  function stepLightbox(delta) {
    if (!lightbox.open || lightbox.items.length < 2) return;
    var n = lightbox.items.length;
    lightbox.index = (lightbox.index + delta + n) % n;
    paintLightbox();
  }

  if (el.lightboxClose) {
    el.lightboxClose.addEventListener("click", function () {
      closeLightbox();
    });
  }
  if (el.lightboxScrim) {
    el.lightboxScrim.addEventListener("click", function () {
      closeLightbox();
    });
  }
  if (el.lightboxPrev) {
    el.lightboxPrev.addEventListener("click", function () {
      stepLightbox(-1);
    });
  }
  if (el.lightboxNext) {
    el.lightboxNext.addEventListener("click", function () {
      stepLightbox(1);
    });
  }

  document.addEventListener("keydown", function (e) {
    if (lightbox.open) {
      if (e.key === "Escape") {
        e.preventDefault();
        closeLightbox();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepLightbox(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        stepLightbox(1);
      }
      return;
    }
    if (cal.open) {
      if (e.key === "Escape") {
        e.preventDefault();
        closeCalendar();
      } else if (e.key === "ArrowLeft") {
        shiftMonth(-1);
      } else if (e.key === "ArrowRight") {
        shiftMonth(1);
      } else if (e.key === "Tab") {
        // 焦点留在弹层内
        var focusables = el.calPanel.querySelectorAll("button:not(:disabled)");
        if (!focusables.length) return;
        var first = focusables[0];
        var last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
      return;
    }
    // 桌面端：← 更早一天，→ 更新一天
    if (state.status !== "ok" || !state.activeDay) return;
    var tag = (e.target && e.target.tagName) || "";
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;
    if (e.key === "ArrowLeft") {
      stepDay(-1);
    } else if (e.key === "ArrowRight") {
      stepDay(1);
    }
  });

  // 卡片底部的「看更早的一天」/ 正倒序切换
  var coverHot = null;

  function hideCoverTip() {
    if (coverHot) {
      coverHot.classList.remove("is-hot");
      coverHot = null;
    }
    if (!el.coverTip) return;
    el.coverTip.hidden = true;
    el.coverTip.classList.remove("is-on");
    el.coverTip.textContent = "";
  }

  function placeCoverTip(clientX, clientY) {
    if (!el.coverTip || el.coverTip.hidden) return;
    var pad = 12;
    var tipW = el.coverTip.offsetWidth || 160;
    var x = clientX;
    var y = clientY;
    if (x < tipW / 2 + pad) x = tipW / 2 + pad;
    if (x > window.innerWidth - tipW / 2 - pad) x = window.innerWidth - tipW / 2 - pad;
    if (y < 48) y = 48;
    el.coverTip.style.left = x + "px";
    el.coverTip.style.top = y + "px";
  }

  function showCoverTip(seg, clientX, clientY) {
    if (!el.coverTip || !seg) return;
    var tip = seg.getAttribute("data-tip") || "";
    if (!tip) {
      hideCoverTip();
      return;
    }
    if (coverHot && coverHot !== seg) coverHot.classList.remove("is-hot");
    coverHot = seg;
    coverHot.classList.add("is-hot");
    el.coverTip.hidden = false;
    el.coverTip.textContent = tip;
    el.coverTip.classList.add("is-on");
    placeCoverTip(clientX, clientY);
  }

  el.dayStage.addEventListener("pointerover", function (e) {
    var seg = e.target.closest ? e.target.closest(".cover-seg") : null;
    if (!seg || !el.dayStage.contains(seg)) return;
    showCoverTip(seg, e.clientX, e.clientY);
  });

  el.dayStage.addEventListener("pointermove", function (e) {
    var seg = e.target.closest ? e.target.closest(".cover-seg") : null;
    if (!seg) return;
    if (coverHot !== seg) showCoverTip(seg, e.clientX, e.clientY);
    else placeCoverTip(e.clientX, e.clientY);
  });

  el.dayStage.addEventListener("pointerout", function (e) {
    var to = e.relatedTarget;
    if (to && (to === coverHot || (coverHot && coverHot.contains && coverHot.contains(to)))) return;
    if (to && to.closest && to.closest(".cover-seg")) return;
    hideCoverTip();
  });

  el.dayStage.addEventListener("click", function (e) {
    var sortBtn = e.target.closest ? e.target.closest("[data-sort-toggle]") : null;
    if (sortBtn) {
      toggleDayOrder();
      return;
    }
    var photo = e.target.closest ? e.target.closest("[data-lightbox-src]") : null;
    if (photo) {
      e.preventDefault();
      openLightboxFrom(photo);
      return;
    }
    var btn = e.target.closest ? e.target.closest(".day-more") : null;
    if (!btn) return;
    var key = btn.getAttribute("data-day");
    if (key) goToDay(key, { enter: "right" });
  });

  if (el.brandLink) {
    el.brandLink.addEventListener("click", function (e) {
      e.preventDefault();
      try {
        history.replaceState(null, "", location.pathname + location.search);
      } catch (err) {}
      var root = document.documentElement;
      var prev = root.style.scrollBehavior;
      if (motionOK()) root.style.scrollBehavior = "smooth";
      try {
        window.scrollTo(0, 0);
      } catch (err2) {}
      root.style.scrollBehavior = prev;
    });
  }

  // 手机左右滑不再切天（避免和页面滚动抢手势）；切天用顶栏 ‹ › / Home / 日历
  // 桌面端仍可用 ← → 键

  // 滑动结束后别让那次触摸再触发卡片里的链接/展开
  el.timeline.addEventListener(
    "click",
    function (e) {
      if (Date.now() < suppressClickUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true
  );

  /* ---------------- 展开 / 收起 长文 ---------------- */

  el.timeline.addEventListener("click", function (e) {
    var btn = e.target.closest ? e.target.closest(".more-btn") : null;
    if (!btn) return;
    var body = btn.parentElement;
    var p = body ? body.querySelector(".entry-details") : null;
    if (!p) return;
    var open = p.classList.toggle("clamp");
    btn.textContent = open ? L().expand : L().collapse;
  });

  window.addEventListener("hashchange", function () {
    var hash = String(location.hash || "");
    if (hash.indexOf("#day-") !== 0) return;
    var key = hash.slice(5);
    clearDayHash();
    if (dayIndex.map[key] && key !== state.activeDay) goToDay(key, { enter: null });
  });

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      pauseRealtime();
      return;
    }
    resumeRealtime();
  });

  document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
  initTheme();
  initLang();
  applyStatsButton();
  load();
})();
