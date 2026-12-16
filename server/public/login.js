const authForm = document.getElementById("authForm");
const authError = document.getElementById("authError");
const usernameInput = document.getElementById("username");
const passwordInput = document.getElementById("password");
const loginBtn = document.getElementById("loginBtn");
const registerBtn = document.getElementById("registerBtn");
const authTitle = document.getElementById("authTitle");
const authSub = document.getElementById("authSub");

function preferRegister() {
  return location.hash.replace("#", "") === "register";
}

function syncModeUi() {
  if (preferRegister()) {
    authTitle.textContent = t("login.register_heading");
    authSub.textContent = t("login.register_sub");
    loginBtn.textContent = t("login.create");
    registerBtn.textContent = t("login.to_login");
  } else {
    authTitle.textContent = t("login.heading");
    authSub.textContent = t("login.sub");
    loginBtn.textContent = t("login.submit");
    registerBtn.textContent = t("login.register_btn");
  }
}

async function submitAuth(mode) {
  authError.classList.add("hidden");
  loginBtn.disabled = true;
  registerBtn.disabled = true;
  try {
    const data = await api(`/api/auth/${mode}`, {
      method: "POST",
      body: JSON.stringify({
        username: usernameInput.value.trim(),
        password: passwordInput.value,
      }),
    });
    setToken(data.token);
    location.href = nextPathAfterLogin();
  } catch (err) {
    authError.textContent = err.message;
    authError.classList.remove("hidden");
  } finally {
    loginBtn.disabled = false;
    registerBtn.disabled = false;
  }
}

/** Allow /login?next=/m (same-origin path only). */
function nextPathAfterLogin() {
  try {
    const next = new URLSearchParams(location.search).get("next") || "";
    if (next.startsWith("/") && !next.startsWith("//") && !next.includes("://")) {
      return next;
    }
  } catch {
    /* ignore */
  }
  return "/app";
}

authForm.addEventListener("submit", (event) => {
  event.preventDefault();
  submitAuth(preferRegister() ? "register" : "login");
});

registerBtn.addEventListener("click", () => {
  if (preferRegister()) {
    location.hash = "";
  } else {
    location.hash = "register";
  }
  syncModeUi();
});

window.addEventListener("hashchange", syncModeUi);
window.addEventListener("ticknote:localechange", () => {
  if (window.TickNoteI18n) window.TickNoteI18n.applyI18n();
  syncModeUi();
  syncPasswordToggle();
});

const passwordToggle = document.getElementById("passwordToggle");

function syncPasswordToggle() {
  if (!passwordToggle || !passwordInput) return;
  const shown = passwordInput.type === "text";
  passwordToggle.classList.toggle("is-shown", shown);
  passwordToggle.setAttribute("aria-pressed", shown ? "true" : "false");
  const key = shown ? "login.hide_password" : "login.show_password";
  passwordToggle.setAttribute(
    "aria-label",
    typeof t === "function" ? t(key) : shown ? "Hide password" : "Show password"
  );
}

if (passwordToggle && passwordInput) {
  passwordToggle.addEventListener("click", () => {
    passwordInput.type = passwordInput.type === "password" ? "text" : "password";
    syncPasswordToggle();
  });
}

(async () => {
  if (window.TickNoteI18n) window.TickNoteI18n.applyI18n();
  syncModeUi();
  syncPasswordToggle();
  if (!getToken()) return;
  try {
    await api("/api/me");
    location.href = nextPathAfterLogin();
  } catch {
    setToken("");
  }
})();
