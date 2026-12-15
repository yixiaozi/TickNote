(function () {
  var KEY = "tn_app_theme", root = document.documentElement;
  var meta = document.querySelector('meta[name="theme-color"]');
  var btn = document.getElementById("themeBtn");
  function isDark() {
    var t = root.dataset.theme;
    if (t === "dark") return true;
    if (t === "light") return false;
    return !!(window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches);
  }
  function paint() {
    if (meta) meta.setAttribute("content", isDark() ? "#121110" : "#f7f5f2");
    if (btn) btn.setAttribute("aria-pressed", isDark() ? "true" : "false");
  }
  function setTheme(next) {
    try {
      if (next) { root.dataset.theme = next; localStorage.setItem(KEY, next); }
      else { delete root.dataset.theme; localStorage.removeItem(KEY); }
    } catch (e) {}
    paint();
  }
  paint();
  if (btn) btn.addEventListener("click", function () {
    setTheme(isDark() ? "light" : "dark");
  });
  if (window.matchMedia) {
    var mq = matchMedia("(prefers-color-scheme: dark)");
    var fn = function () { if (!root.dataset.theme) paint(); };
    if (mq.addEventListener) mq.addEventListener("change", fn);
    else if (mq.addListener) mq.addListener(fn);
  }
})();
