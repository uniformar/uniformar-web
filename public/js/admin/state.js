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
  editingOriginalStocks: null,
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
  localStorage.removeItem("uniformar_admin_pw_saved");
  location.reload();
}

export async function callAdminApi(path, payload = {}) {
  return apiPost(
    path,
    { password: state.pw, ...payload },
    { onUnauthorized: handleUnauthorized }
  );
}

export async function saveConfigApi(configObj, successMsg = "Configuración guardada ✓") {
  if (!state.loaded) {
    toast("Todavía no se cargaron los datos. Recargá la página e intentá de nuevo.", true, true);
    return false;
  }
  try {
    const res = await callAdminApi("/api/save-config", { config: configObj });
    state.config = res.config || configObj;
    toast(successMsg);
    return true;
  } catch (err) {
    toast(err.message || "No se pudo guardar la configuración.", true, true);
    return false;
  }
}

export async function saveProductApi(product, originalStocks = null, successMsg = "Producto guardado ✓") {
  if (!state.loaded) {
    toast("Todavía no se cargaron los datos. Recargá la página e intentá de nuevo.", true, true);
    return null;
  }
  try {
    const res = await callAdminApi("/api/save-product", {
      action: "upsert",
      product,
      originalStocks
    });
    const saved = res.product;
    const idx = state.products.findIndex((p) => p.id === saved.id);
    if (idx >= 0) state.products[idx] = saved;
    else state.products.push(saved);
    if (Array.isArray(res.nuevosMovimientos) && res.nuevosMovimientos.length) {
      state.movimientos.push(...res.nuevosMovimientos);
    }
    toast(successMsg);
    return saved;
  } catch (err) {
    toast(err.message || "No se pudo guardar el producto.", true, true);
    return null;
  }
}

export async function deleteProductApi(id) {
  if (!state.loaded) return false;
  try {
    await callAdminApi("/api/save-product", { action: "delete", id });
    state.products = state.products.filter((p) => p.id !== id);
    toast("Producto eliminado ✓");
    return true;
  } catch (err) {
    toast(err.message || "No se pudo eliminar el producto.", true, true);
    return false;
  }
}

export async function reorderProductsApi(orderedIds) {
  if (!state.loaded) return false;
  try {
    await callAdminApi("/api/reorder-products", { orderedIds });
    toast("Orden actualizado ✓");
    return true;
  } catch (err) {
    toast(err.message || "No se pudo guardar el orden.", true, true);
    return false;
  }
}

export async function saveAll(successMsg) {
  if (!state.loaded) {
    toast("No se cargaron los datos actuales todavía. Recargá la página e intentá de nuevo.", true, true);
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
