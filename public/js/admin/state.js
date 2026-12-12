import { apiPost } from "../shared/api.js";
import { toast } from "../shared/ui.js";

export const state = {
  config: {},
  products: [],
  movimientos: [],
  ventas: [],
  compras: [],
  proveedores: [],
  clientes: [],
  categorias: [],
  mediaStats: { configInline: 0, productInline: 0, totalInline: 0, totalUrl: 0 },
  editing: null,
  pw: "",
  loaded: false,
  cart: [],
  cartCompra: []
};

const listeners = new Set();

export function onRefresh(fn) {
  listeners.add(fn);
}

export function notifyRefresh(scope = "all") {
  listeners.forEach((fn) => {
    try { fn(scope); } catch (e) { console.error(e); }
  });
}

export function handleUnauthorized() {
  toast("Sesión inválida, volvé a ingresar.", true);
  sessionStorage.removeItem("uniformar_admin_pw");
  location.reload();
}

export async function callAdminApi(path, payload = {}) {
  return apiPost(
    path,
    { password: state.pw, ...payload },
    { onUnauthorized: handleUnauthorized }
  );
}

export async function saveAll(successMsg) {
  if (!state.loaded) {
    toast(
      "No se cargaron los datos actuales todavía, así que no puedo guardar (para evitar borrar algo sin querer). Recargá la página e intentá de nuevo.",
      true,
      true
    );
    return false;
  }
  try {
    await callAdminApi("/api/save-data", {
      config: state.config,
      products: state.products
    });
    toast(successMsg || "Guardado ✓");
    return true;
  } catch (err) {
    toast(err.message || "No se pudo guardar. Revisá tu conexión.", true, true);
    return false;
  }
}
