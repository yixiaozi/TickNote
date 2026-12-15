(function () {
  const RING_R = 52;
  const RING_C = 2 * Math.PI * RING_R;

  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function paintClock() {
    const now = new Date();
    const sec = now.getSeconds() + now.getMilliseconds() / 1000;
    const label =
      typeof t === "function"
        ? t("landing.live_minute", {
            hh: pad(now.getHours()),
            mm: pad(now.getMinutes()),
            ss: pad(now.getSeconds()),
          })
        : `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

    document.querySelectorAll("[data-minute-ring]").forEach((root) => {
      const value = root.querySelector(".ring-value");
      const num = root.querySelector("[data-ring-sec]");
      if (value) {
        value.style.strokeDasharray = String(RING_C);
        value.style.strokeDashoffset = String(RING_C * (1 - sec / 60));
      }
      if (num) num.textContent = pad(now.getSeconds());
    });

    document.querySelectorAll("[data-live-minute]").forEach((el) => {
      el.textContent = label;
    });

    const hour = String(now.getHours());
    document.querySelectorAll("[data-hour-score] i").forEach((cell) => {
      cell.classList.toggle("is-now", cell.dataset.hour === hour);
    });
  }

  function ensureHours() {
    document.querySelectorAll("[data-hour-score]").forEach((box) => {
      if (box.childElementCount) return;
      for (let h = 0; h < 24; h += 1) {
        const cell = document.createElement("i");
        cell.dataset.hour = String(h);
        cell.title = `${pad(h)}:00`;
        box.appendChild(cell);
      }
    });
  }

  function countUp(el, target) {
    const n = Math.max(0, Number(target) || 0);
    const reduce =
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || n === 0) {
      el.textContent = String(n);
      return;
    }
    const start = performance.now();
    const dur = 720;
    function frame(now) {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - (1 - p) ** 3;
      el.textContent = String(Math.round(n * eased));
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function bindCopy() {
    document.querySelectorAll("[data-copy]").forEach((button) => {
      if (button.dataset.copyBound) return;
      button.dataset.copyBound = "1";
      button.addEventListener("click", async () => {
        const text = button.getAttribute("data-copy") || "";
        const key = button.getAttribute("data-i18n");
        try {
          await navigator.clipboard.writeText(text);
          button.textContent = typeof t === "function" ? t("landing.copied") : "Copied";
          window.setTimeout(() => {
            if (key && typeof t === "function") button.textContent = t(key);
          }, 1400);
        } catch {
          button.textContent =
            typeof t === "function" ? t("settings.mcp_copy_failed") : "Copy failed";
        }
      });
    });
  }

  ensureHours();
  bindCopy();
  paintClock();
  window.setInterval(paintClock, 200);
  window.addEventListener("ticknote:localechange", paintClock);

  window.TickNoteStudio = { countUp, paintClock };
})();
