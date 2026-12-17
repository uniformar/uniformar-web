import { $ } from "../shared/ui.js";
import { apiPost } from "../shared/api.js";
import { state } from "./state.js";

const SESSION_KEY = "uniformar_admin_pw";
const LOCAL_KEY = "uniformar_admin_pw_saved";

export function clearStoredAuth() {
  sessionStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(LOCAL_KEY);
}

export function initAuth(onAuthenticated) {
  function showApp() {
    $("#login-view").classList.add("hidden");
    $("#app-view").classList.remove("hidden");
    onAuthenticated();
  }

  async function tryLogin() {
    const pass = $("#login-pass").value;
    const remember = $("#login-remember") ? $("#login-remember").checked : true;
    $("#login-error").textContent = "";
    try {
      const data = await apiPost("/api/check-password", { password: pass });
      if (data.ok) {
        state.pw = pass;
        clearStoredAuth();
        if (remember) localStorage.setItem(LOCAL_KEY, pass);
        else sessionStorage.setItem(SESSION_KEY, pass);
        showApp();
      } else {
        $("#login-error").textContent = data.error || "Contraseña incorrecta.";
      }
    } catch (err) {
      $("#login-error").textContent = err.message || "Error de conexión.";
    }
  }

  $("#login-btn").addEventListener("click", tryLogin);
  $("#login-pass").addEventListener("keydown", (e) => {
    if (e.key === "Enter") tryLogin();
  });
  $("#logout-btn").addEventListener("click", () => {
    clearStoredAuth();
    location.reload();
  });

  const savedPw = localStorage.getItem(LOCAL_KEY) || sessionStorage.getItem(SESSION_KEY);
  if (savedPw) {
    state.pw = savedPw;
    showApp();
  }
}
