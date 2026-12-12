const crypto = require("crypto");
const { getStore } = require("@netlify/blobs");

function buildStore(name) {
  const siteID = (process.env.BLOBS_SITE_ID || "").trim();
  const token = (process.env.BLOBS_TOKEN || "").trim();
  if (siteID && token) {
    return getStore({ name, siteID, token, consistency: "strong" });
  }
  return getStore({ name, consistency: "strong" });
}

function uniformarStore() {
  return buildStore("uniformar");
}

function mediaStore() {
  return buildStore("uniformar-media");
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
 * Carga rápida solo para la tienda pública (no lee ventas, compras,
 * clientes, proveedores ni movimientos).
 */
async function cargarCatalogoPublico(store) {
  let [config, productos, categorias] = await Promise.all([
    store.get("config", { type: "json" }),
    store.get("productos", { type: "json" }),
    store.get("categorias", { type: "json" })
  ]);

  if (!config || !productos) {
    const legacy = await store.get("store", { type: "json" });
    if (legacy) {
      config = config || legacy.config || {};
      productos = productos || legacy.products || [];
    }
  }

  config = { ...DEFAULT_CONFIG, ...(config || {}) };
  productos = (productos || []).map(normalizarProducto);
  categorias = categorias || [];
  return { config, productos, categorias };
}

/**
 * Carga completa para el panel de administración y operaciones de servidor.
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
  if (!body || body.password !== adminPassword) {
    return { ok: false, status: 401, error: "Contraseña incorrecta" };
  }
  return { ok: true };
}

function uid(prefix) {
  return prefix + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/* ---------------- Sanitización pública ---------------- */
function sanitizePublicConfig(config) {
  const c = { ...DEFAULT_CONFIG, ...(config || {}) };
  return {
    nombreTienda: c.nombreTienda,
    heroTitulo: c.heroTitulo,
    heroTagline: c.heroTagline,
    descripcion: c.descripcion,
    whatsapp: c.whatsapp,
    instagram: c.instagram,
    email: c.email,
    ubicacion: c.ubicacion,
    mensajeEnvios: c.mensajeEnvios,
    colorPrimario: c.colorPrimario,
    colorAcento: c.colorAcento,
    logoDataUrl: c.logoDataUrl,
    bannerDataUrl: c.bannerDataUrl,
    faviconDataUrl: c.faviconDataUrl,
    horarios: c.horarios,
    metodosPago: c.metodosPago,
    mostrarPrecios: c.mostrarPrecios !== false
  };
}

function sanitizePublicProduct(p) {
  return {
    id: p.id,
    sku: p.sku || "",
    nombre: p.nombre || "",
    categoria: p.categoria || "",
    descripcion: p.descripcion || "",
    destacado: !!p.destacado,
    imagenes: Array.isArray(p.imagenes) ? p.imagenes : [],
    colores: (p.colores || []).map((c) => ({
      nombre: c.nombre || "",
      hex: c.hex || "#cccccc",
      talles: (c.talles || []).map((t) => ({
        talle: t.talle || "",
        stock: Number(t.stock) || 0,
        precio: Number(t.precio) || 0
      }))
    }))
  };
}

/* ---------------- Almacenamiento de medios (Netlify Blobs) ---------------- */
const ALLOWED_MIME = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"]);
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB

function isInlineImage(str) {
  return typeof str === "string" && str.startsWith("data:image/");
}

function parseDataUrl(dataUrl) {
  if (typeof dataUrl !== "string") return null;
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  let contentType = match[1].toLowerCase();
  if (contentType === "image/jpg") contentType = "image/jpeg";
  if (!ALLOWED_MIME.has(contentType)) return null;
  const cleanB64 = match[2].replace(/\s+/g, "");
  const buffer = Buffer.from(cleanB64, "base64");
  if (!buffer.length || buffer.length > MAX_IMAGE_BYTES) return null;
  const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  return { contentType, buffer, arrayBuffer, size: buffer.length };
}

async function saveMediaFromDataUrl(mStore, dataUrl) {
  const parsed = parseDataUrl(dataUrl);
  if (!parsed) throw new Error("Imagen inválida o demasiado grande (máximo 4 MB).");
  const hash = crypto.createHash("sha256").update(parsed.buffer).digest("hex").slice(0, 20);
  const id = "img_" + hash;
  await mStore.set(id, parsed.arrayBuffer, {
    metadata: {
      contentType: parsed.contentType,
      size: parsed.size,
      createdAt: new Date().toISOString()
    }
  });
  return { id, url: `/api/img?id=${id}`, size: parsed.size, contentType: parsed.contentType };
}

function getMediaStats(config, productos) {
  let configInline = 0;
  let productInline = 0;
  let totalUrl = 0;

  ["logoDataUrl", "bannerDataUrl", "faviconDataUrl"].forEach((k) => {
    const val = config && config[k];
    if (isInlineImage(val)) configInline++;
    else if (val) totalUrl++;
  });

  (productos || []).forEach((p) => {
    (p.imagenes || []).forEach((im) => {
      if (isInlineImage(im)) productInline++;
      else if (im) totalUrl++;
    });
  });

  return {
    configInline,
    productInline,
    totalInline: configInline + productInline,
    totalUrl
  };
}

module.exports = {
  uniformarStore,
  mediaStore,
  cargarCatalogoPublico,
  cargarBase,
  guardarBase,
  checkPassword,
  normalizarProducto,
  sanitizePublicConfig,
  sanitizePublicProduct,
  isInlineImage,
  parseDataUrl,
  saveMediaFromDataUrl,
  getMediaStats,
  DEFAULT_CONFIG,
  uid
};
