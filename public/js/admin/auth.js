import { $ } from "../shared/ui.js";
import { apiPost } from "../shared/api.js";
import { state } from "./state.js";

const SESSION_KEY = "uniformar_admin_pw";

export function initAuth(onAuthenticated) {
  function showApp() {
    $("#login-view").classList.add("hidden");
    $("#app-view").classList.remove("hidden");
    onAuthenticated();
  }

  async function tryLogin() {
    const pass = $("#login-pass").value;
    $("#login-error").textContent = "";
    try {
      const data = await apiPost("/api/check-password", { password: pass });
      if (data.ok) {
        state.pw = pass;
        sessionStorage.setItem(SESSION_KEY, pass);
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
    sessionStorage.removeItem(SESSION_KEY);
    location.reload();
  });

  const savedPw = sessionStorage.getItem(SESSION_KEY);
  if (savedPw) {
    state.pw = savedPw;
    showApp();
  }
}
