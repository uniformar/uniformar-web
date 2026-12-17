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
  guiaTallesImg: "",
  guiaTallesNota: "",
  horarios: "",
  metodosPago: "",
  mostrarPrecios: true,
  stockBajoUmbral: 3
};

const TALLE_ALIASES = {
  "2XS": "XXS",
  XXS: "XXS",
  XS: "XS",
  S: "S",
  M: "M",
  L: "L",
  XL: "XL",
  XXL: "2XL",
  "2XL": "2XL",
  XXXL: "3XL",
  "3XL": "3XL",
  XXXXL: "4XL",
  "4XL": "4XL",
  XXXXXL: "5XL",
  "5XL": "5XL",
  XXXXXXL: "6XL",
  "6XL": "6XL",
  "7XL": "7XL"
};

const TALLE_RANK = {
  XXS: 1,
  XS: 2,
  S: 3,
  M: 4,
  L: 5,
  XL: 6,
  "2XL": 7,
  XXL: 7,
  "3XL": 8,
  XXXL: 8,
  "4XL": 9,
  "5XL": 10,
  "6XL": 11,
  "7XL": 12
};

function canonicalizarTalle(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  const compact = trimmed.toUpperCase().replace(/[\s-]+/g, "");
  if (TALLE_ALIASES[compact]) return TALLE_ALIASES[compact];
  return trimmed;
}

function ordenarTallesObjs(talles) {
  return [...(talles || [])].sort((a, b) => {
    const ua = canonicalizarTalle(a && a.talle).toUpperCase();
    const ub = canonicalizarTalle(b && b.talle).toUpperCase();
    const ra = TALLE_RANK[ua], rb = TALLE_RANK[ub];
    if (ra && rb) return ra - rb;
    if (ra) return -1;
    if (rb) return 1;
    const na = Number(ua), nb = Number(ub);
    if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
    return ua.localeCompare(ub, "es");
  });
}

function normStr(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

const COLOR_FAMILIES = [
  { grupo: "Negro", keys: ["negro", "black", "carbon"], hex: "#1C1F24" },
  { grupo: "Blanco", keys: ["blanco", "white", "marfil", "off white"], hex: "#F5F7FA" },
  { grupo: "Azul", keys: ["azul", "marino", "francia", "petroleo", "navy", "aero", "indigo"], hex: "#05396C" },
  { grupo: "Celeste", keys: ["celeste", "cielo", "aqua", "sky"], hex: "#6EC1E4" },
  { grupo: "Turquesa", keys: ["turquesa", "teal", "esmeralda"], hex: "#1FA6A0" },
  { grupo: "Verde", keys: ["verde", "oliva", "militar", "menta", "musgo", "agua", "sage"], hex: "#2E7D5B" },
  { grupo: "Rosa", keys: ["rosa", "fucsia", "fuccia", "magenta", "coral", "salmon", "chicle", "nude"], hex: "#E57AA8" },
  { grupo: "Violeta", keys: ["violeta", "lila", "lavanda", "morado", "uva", "purpura", "ciruela"], hex: "#7B5EA7" },
  { grupo: "Bordó", keys: ["bordo", "vino", "borgoña", "borgona", "granate"], hex: "#7A1F2B" },
  { grupo: "Rojo", keys: ["rojo", "carmesi", "terracota"], hex: "#C0392B" },
  { grupo: "Gris", keys: ["gris", "melange", "plomo", "grafito", "plata", "topo"], hex: "#8B95A1" },
  { grupo: "Beige", keys: ["beige", "arena", "crema", "camel", "vison", "chocolate", "marron", "cacao"], hex: "#C8B398" },
  { grupo: "Amarillo", keys: ["amarillo", "mostaza", "oro", "dorado"], hex: "#E3B83B" },
  { grupo: "Naranja", keys: ["naranja", "durazno", "mandarina"], hex: "#E07A38" },
  { grupo: "Estampado", keys: ["estampa", "floreado", "flores", "cuadros", "rayado", "lunares", "print"], hex: "#64748B" }
];

function inferirColorGrupo(colorStr, fallbackNombre) {
  const src = normStr(colorStr || "") || normStr(fallbackNombre || "");
  if (!src) return "";
  for (const fam of COLOR_FAMILIES) {
    if (fam.keys.some((k) => src.includes(k))) return fam.grupo;
  }
  return colorStr ? "Otro" : "";
}

function inferirColorHex(colorStr, fallbackHex) {
  if (fallbackHex && /^#[0-9a-fA-F]{6}$/.test(fallbackHex)) return fallbackHex;
  const src = normStr(colorStr || "");
  for (const fam of COLOR_FAMILIES) {
    if (fam.keys.some((k) => src.includes(k))) return fam.hex;
  }
  return "#05396C";
}

function inferirModeloYColor(nombre, colorExistente) {
  const rawName = String(nombre || "").trim();
  const match = /^(.*?)\s*\(([^)]+)\)\s*$/.exec(rawName);
  const modeloBase = match ? match[1].trim() : rawName;
  const colorEnNombre = match ? match[2].trim() : "";

  const colClean = String(colorExistente || "").trim();
  const esGenerico = !colClean || /^(unico|único|default|sin color|-|—)$/i.test(colClean);
  const color = !esGenerico ? colClean : (colorEnNombre || colClean || "");

  return { modeloBase: modeloBase || rawName, color };
}

const TELAS_CONOCIDAS = [
  { label: "Acrocel", keys: ["acrocel"] },
  { label: "Arciel", keys: ["arciel"] },
  { label: "Batista", keys: ["batista"] },
  { label: "Spandex / Elastizado", keys: ["spandex", "elastizado", "elastizada", "lycra", "stretch"] },
  { label: "Poplin", keys: ["poplin"] },
  { label: "Gabardina", keys: ["gabardina"] }
];

function inferirTela(nombre, descripcion) {
  const txt = normStr(`${nombre || ""} ${descripcion || ""}`);
  for (const t of TELAS_CONOCIDAS) {
    if (t.keys.some((k) => txt.includes(k))) return t.label;
  }
  return "";
}

function normalizarTalle(t) {
  return {
    talle: canonicalizarTalle(t && t.talle),
    stock: Math.max(0, Number(t && t.stock) || 0),
    precio: Math.max(0, Number(t && t.precio) || 0),
    precioAnterior: Math.max(0, Number(t && t.precioAnterior) || 0)
  };
}

function esProductoV1(p) {
  if (!p || typeof p !== "object") return false;
  return p.schemaVersion !== 2 || (!Array.isArray(p.talles) && Array.isArray(p.colores));
}

function tieneTallesNoCanonicos(productos) {
  for (const p of productos || []) {
    const list = Array.isArray(p && p.talles) ? p.talles : [];
    const seen = new Set();
    for (const t of list) {
      const raw = String(t && t.talle || "").trim();
      const canon = canonicalizarTalle(raw);
      if (raw !== canon) return true;
      const key = canon.toUpperCase();
      if (key && seen.has(key)) return true;
      if (key) seen.add(key);
    }
  }
  return false;
}

function normalizarProductoV2(p) {
  const now = new Date().toISOString();
  const nombre = String(p.nombre || "").trim();
  const inferred = inferirModeloYColor(nombre, p.color);
  const color = String(p.color !== undefined ? p.color : inferred.color).trim();
  const modeloBase = String(p.modeloBase || inferred.modeloBase || nombre).trim();
  const colorGrupo = String(p.colorGrupo || inferirColorGrupo(color, nombre)).trim();
  const colorHex = inferirColorHex(color, p.colorHex);
  const tela = String(p.tela !== undefined ? p.tela : inferirTela(nombre, p.descripcion)).trim();

  const rawTalles = Array.isArray(p.talles)
    ? p.talles
    : (Array.isArray(p.colores) && p.colores[0] && Array.isArray(p.colores[0].talles) ? p.colores[0].talles : []);

  const tallesMap = new Map();
  rawTalles.forEach((t) => {
    const nt = normalizarTalle(t);
    if (!nt.talle) return;
    const key = nt.talle.toUpperCase();
    if (tallesMap.has(key)) {
      const prev = tallesMap.get(key);
      prev.stock += nt.stock;
      if (nt.precio && (!prev.precio || nt.stock > 0)) prev.precio = nt.precio;
      if (nt.precioAnterior && !prev.precioAnterior) prev.precioAnterior = nt.precioAnterior;
    } else {
      tallesMap.set(key, nt);
    }
  });

  return {
    id: p.id || uid("p"),
    schemaVersion: 2,
    sku: String(p.sku || "").trim(),
    nombre,
    modeloBase,
    color,
    colorHex,
    colorGrupo,
    tela,
    categoria: String(p.categoria || "").trim(),
    costo: Math.max(0, Number(p.costo) || 0),
    descripcion: String(p.descripcion || "").trim(),
    etiquetas: Array.isArray(p.etiquetas) ? p.etiquetas.map((e) => String(e).trim()).filter(Boolean) : [],
    activo: p.activo !== false,
    destacado: !!p.destacado,
    nuevo: !!p.nuevo,
    imagenes: Array.isArray(p.imagenes) ? p.imagenes.filter(Boolean) : [],
    talles: ordenarTallesObjs([...tallesMap.values()]),
    creadoEn: p.creadoEn || now,
    updatedAt: p.updatedAt || now,
    legacyProductId: p.legacyProductId || null,
    legacyColor: p.legacyColor || null
  };
}

function migrarListaProductosV2(productos) {
  const out = [];
  for (const p of productos || []) {
    if (!esProductoV1(p)) {
      out.push(normalizarProductoV2(p));
      continue;
    }

    const colores = Array.isArray(p.colores) ? p.colores : [];
    if (colores.length <= 1) {
      const c0 = colores[0] || {};
      const { modeloBase, color } = inferirModeloYColor(p.nombre, c0.nombre);
      out.push(
        normalizarProductoV2({
          ...p,
          modeloBase,
          color,
          colorHex: inferirColorHex(color, c0.hex),
          colorGrupo: inferirColorGrupo(color, p.nombre),
          tela: p.tela || inferirTela(p.nombre, p.descripcion),
          talles: c0.talles || [],
          legacyProductId: p.legacyProductId || p.id,
          legacyColor: c0.nombre || null
        })
      );
    } else {
      const { modeloBase } = inferirModeloYColor(p.nombre, "");
      colores.forEach((c, idx) => {
        const cName = String(c.nombre || "").trim() || `Color ${idx + 1}`;
        const newId = idx === 0 ? p.id : `${p.id}__c${idx}`;
        const newName = idx === 0 && normStr(p.nombre).includes(normStr(cName))
          ? p.nombre
          : `${modeloBase} (${cName})`;
        out.push(
          normalizarProductoV2({
            ...p,
            id: newId,
            nombre: newName,
            modeloBase,
            color: cName,
            colorHex: inferirColorHex(cName, c.hex),
            colorGrupo: inferirColorGrupo(cName, newName),
            tela: p.tela || inferirTela(p.nombre, p.descripcion),
            imagenes: [...(p.imagenes || [])],
            talles: c.talles || [],
            legacyProductId: p.id,
            legacyColor: cName
          })
        );
      });
    }
  }
  return out;
}

function buscarProductoParaItem(productos, item) {
  if (!item) return null;
  if (item.color) {
    const byLegacy = productos.find(
      (p) => p.legacyProductId === item.productoId && p.legacyColor && normStr(p.legacyColor) === normStr(item.color)
    );
    if (byLegacy) return byLegacy;
  }
  const exact = productos.find((p) => p.id === item.productoId);
  if (exact) return exact;
  if (item.productoNombre) {
    const byName = productos.find((p) => normStr(p.nombre) === normStr(item.productoNombre));
    if (byName) return byName;
  }
  return null;
}

function buscarTalleObj(prod, talleStr) {
  if (!prod) return null;
  const target = canonicalizarTalle(talleStr).toUpperCase();
  return (prod.talles || []).find((t) => canonicalizarTalle(t.talle).toUpperCase() === target) || null;
}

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
  productos = migrarListaProductosV2(productos || []);
  categorias = categorias || [];
  return { config, productos, categorias };
}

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

  let migradoLegacy = false;
  if (!config || !productos) {
    const legacy = await store.get("store", { type: "json" });
    if (legacy) {
      config = config || legacy.config || {};
      productos = productos || legacy.products || [];
      migradoLegacy = true;
    }
  }

  config = { ...DEFAULT_CONFIG, ...(config || {}) };
  const rawProductos = productos || [];
  const necesitaMigracionV2 = rawProductos.some(esProductoV1);
  const necesitaNormTalles = !necesitaMigracionV2 && tieneTallesNoCanonicos(rawProductos);

  if (necesitaMigracionV2) {
    const existingBackup = await store.get("backup_pre_schema_v2");
    if (!existingBackup && rawProductos.length) {
      await store.setJSON("backup_pre_schema_v2", {
        fecha: new Date().toISOString(),
        cantidadOriginal: rawProductos.length,
        productos: rawProductos
      });
    }
  }

  if (necesitaNormTalles) {
    const existingSizeBackup = await store.get("backup_pre_size_norm_v1");
    if (!existingSizeBackup && rawProductos.length) {
      await store.setJSON("backup_pre_size_norm_v1", {
        fecha: new Date().toISOString(),
        cantidadOriginal: rawProductos.length,
        productos: rawProductos
      });
    }
  }

  productos = migrarListaProductosV2(rawProductos);
  movimientos = movimientos || [];
  ventas = ventas || [];
  compras = compras || [];
  proveedores = proveedores || [];
  clientes = clientes || [];
  categorias = categorias || [];

  if (migradoLegacy || necesitaMigracionV2 || necesitaNormTalles) {
    await Promise.all([
      store.setJSON("config", config),
      store.setJSON("productos", productos)
    ]);
  }

  return {
    config,
    productos,
    movimientos,
    ventas,
    compras,
    proveedores,
    clientes,
    categorias,
    schemaMigratedNow: necesitaMigracionV2,
    sizesNormalizedNow: necesitaNormTalles
  };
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
    guiaTallesImg: c.guiaTallesImg,
    guiaTallesNota: c.guiaTallesNota,
    horarios: c.horarios,
    metodosPago: c.metodosPago,
    mostrarPrecios: c.mostrarPrecios !== false
  };
}

function sanitizePublicProduct(p) {
  return {
    id: p.id,
    schemaVersion: 2,
    sku: p.sku || "",
    nombre: p.nombre || "",
    modeloBase: p.modeloBase || p.nombre || "",
    color: p.color || "",
    colorHex: p.colorHex || "#05396C",
    colorGrupo: p.colorGrupo || "",
    tela: p.tela || "",
    categoria: p.categoria || "",
    descripcion: p.descripcion || "",
    etiquetas: Array.isArray(p.etiquetas) ? p.etiquetas : [],
    destacado: !!p.destacado,
    nuevo: !!p.nuevo,
    creadoEn: p.creadoEn || "",
    imagenes: Array.isArray(p.imagenes) ? p.imagenes : [],
    talles: (p.talles || []).map((t) => ({
      talle: canonicalizarTalle(t.talle),
      stock: Number(t.stock) || 0,
      precio: Number(t.precio) || 0,
      precioAnterior: Number(t.precioAnterior) || 0
    }))
  };
}

/* ---------------- Almacenamiento de medios (Netlify Blobs) ---------------- */
const ALLOWED_MIME = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"]);
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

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

  ["logoDataUrl", "bannerDataUrl", "faviconDataUrl", "guiaTallesImg"].forEach((k) => {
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
  normalizarProducto: normalizarProductoV2,
  normalizarProductoV2,
  normalizarTalle,
  canonicalizarTalle,
  ordenarTallesObjs,
  esProductoV1,
  migrarListaProductosV2,
  buscarProductoParaItem,
  buscarTalleObj,
  inferirColorGrupo,
  inferirColorHex,
  inferirModeloYColor,
  inferirTela,
  sanitizePublicConfig,
  sanitizePublicProduct,
  isInlineImage,
  parseDataUrl,
  saveMediaFromDataUrl,
  getMediaStats,
  DEFAULT_CONFIG,
  COLOR_FAMILIES,
  uid
};
