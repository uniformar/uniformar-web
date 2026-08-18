const { getStore } = require("@netlify/blobs");

function uniformarStore() {
  const siteID = (process.env.BLOBS_SITE_ID || "").trim();
  const token = (process.env.BLOBS_TOKEN || "").trim();
  if (siteID && token) {
    return getStore({ name: "uniformar", siteID, token, consistency: "strong" });
  }
  return getStore({ name: "uniformar", consistency: "strong" });
}

const DEFAULT_CONFIG = {
  nombreTienda: "UniformAR",
  heroTitulo: "UNIFORMAR",
  heroTagline: "ambos que te cuidan a vos",
  descripcion: "Ambos y uniformes de salud. Comodidad y estilo para tu día a día.",
  whatsapp: "5492657296637",
  instagram: "uniformar_",
  email: "",
  ubicacion: "Villa Mercedes, San Luis",
  mensajeEnvios: "Retiro en Villa Mercedes o envíos a todo el país.",
  colorPrimario: "#05396C",
  colorAcento: "#00AEEF",
  logoDataUrl: "",
  bannerDataUrl: "",
  faviconDataUrl: "",
  horarios: "",
  metodosPago: "",
  mostrarPrecios: true,
  stockBajoUmbral: 3
};

function normalizarProducto(p) {
  return {
    sku: "",
    costo: 0,
    activo: true,
    destacado: false,
    imagenes: [],
    ...p,
    colores: (p.colores || []).map((c) => ({
      ...c,
      talles: (c.talles || []).map((t) => ({
        ...t,
        stock: Number(t.stock) || 0,
        precio: Number(t.precio) || 0
      }))
    }))
  };
}

/**
 * Carga config + productos + movimientos + ventas.
 *
 * Hasta la Fase 1, todo vivía en una única clave "store" (formato viejo:
 * { config, products }). Si esa clave existe pero las nuevas ("config",
 * "productos") todavía no, se migra UNA sola vez y se deja "store" intacta
 * como respaldo (nunca se borra). Así no se pierde nada de lo ya cargado.
 */
async function cargarBase(store) {
  let [config, productos, movimientos, ventas, compras, proveedores, clientes, categorias] = await Promise.all([
    store.get("config", { type: "json" }),
    store.get("productos", { type: "json" }),
    store.get("movimientos", { type: "json" }),
    store.get("ventas", { type: "json" }),
    store.get("compras", { type: "json" }),
    store.get("proveedores", { type: "json" }),
    store.get("clientes", { type: "json" }),
    store.get("categorias", { type: "json" })
  ]);

  let migrado = false;
  if (!config || !productos) {
    const legacy = await store.get("store", { type: "json" });
    if (legacy) {
      config = config || legacy.config || {};
      productos = productos || legacy.products || [];
      migrado = true;
    }
  }

  config = { ...DEFAULT_CONFIG, ...(config || {}) };
  productos = (productos || []).map(normalizarProducto);
  movimientos = movimientos || [];
  ventas = ventas || [];
  compras = compras || [];
  proveedores = proveedores || [];
  clientes = clientes || [];
  categorias = categorias || [];

  if (migrado) {
    await Promise.all([store.setJSON("config", config), store.setJSON("productos", productos)]);
  }

  return { config, productos, movimientos, ventas, compras, proveedores, clientes, categorias };
}

async function guardarBase(store, { config, productos, movimientos, ventas, compras, proveedores, clientes, categorias }) {
  const ops = [];
  if (config !== undefined) ops.push(store.setJSON("config", config));
  if (productos !== undefined) ops.push(store.setJSON("productos", productos));
  if (movimientos !== undefined) ops.push(store.setJSON("movimientos", movimientos));
  if (ventas !== undefined) ops.push(store.setJSON("ventas", ventas));
  if (compras !== undefined) ops.push(store.setJSON("compras", compras));
  if (proveedores !== undefined) ops.push(store.setJSON("proveedores", proveedores));
  if (clientes !== undefined) ops.push(store.setJSON("clientes", clientes));
  if (categorias !== undefined) ops.push(store.setJSON("categorias", categorias));
  await Promise.all(ops);
}

function checkPassword(body) {
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminPassword) {
    return { ok: false, status: 500, error: "El sitio no tiene configurada la variable ADMIN_PASSWORD en Netlify." };
  }
  if (body.password !== adminPassword) {
    return { ok: false, status: 401, error: "Contraseña incorrecta" };
  }
  return { ok: true };
}

function uid(prefix) {
  return prefix + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

module.exports = { uniformarStore, cargarBase, guardarBase, checkPassword, normalizarProducto, DEFAULT_CONFIG, uid };
