export const fmt = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 0
});

export function escHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function escAttr(value) {
  return escHtml(value);
}

export function norm(str) {
  return (str || "")
    .toString()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function stripHtml(raw) {
  const s = String(raw || "");
  if (!s.includes("<")) return s;
  const doc = new DOMParser().parseFromString(s, "text/html");
  return (doc.body && doc.body.textContent) || "";
}

const SAFE_TAGS = new Set(["P", "BR", "STRONG", "B", "EM", "I", "UL", "OL", "LI"]);

export function sanitizeRichDescription(raw) {
  const input = String(raw || "").trim();
  if (!input) return "";

  const isStaticSizesLine = (text) => /^talles?\s+disponibles?\s*:/i.test(norm(text).trim());

  if (!/<[a-z][\s\S]*>/i.test(input)) {
    const lines = input
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !isStaticSizesLine(l));
    return lines.map((l) => `<p>${escHtml(l)}</p>`).join("");
  }

  const doc = new DOMParser().parseFromString(input, "text/html");

  function cleanNode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      return escHtml(node.textContent || "");
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return "";

    const tag = node.tagName.toUpperCase();
    if (tag === "SCRIPT" || tag === "STYLE" || tag === "IFRAME" || tag === "OBJECT") {
      return "";
    }

    const inner = [...node.childNodes].map(cleanNode).join("");
    if (tag === "BR") return "<br>";

    const textOnly = (node.textContent || "").trim();
    if ((tag === "P" || tag === "LI" || tag === "DIV") && isStaticSizesLine(textOnly)) {
      return "";
    }

    if (SAFE_TAGS.has(tag)) {
      if (!inner.trim()) return "";
      const lower = tag.toLowerCase();
      return `<${lower}>${inner}</${lower}>`;
    }
    return inner;
  }

  return [...doc.body.childNodes].map(cleanNode).join("").trim();
}

export function uid(prefix = "p") {
  return prefix + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function waLink(number, text) {
  const n = (number || "").replace(/\D/g, "");
  return `https://wa.me/${n}${text ? "?text=" + encodeURIComponent(text) : ""}`;
}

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

export function canonicalTalle(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  const compact = trimmed.toUpperCase().replace(/[\s-]+/g, "");
  if (TALLE_ALIASES[compact]) return TALLE_ALIASES[compact];
  return trimmed;
}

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

export function sortTalles(list) {
  const unique = new Map();
  (list || []).forEach((item) => {
    const canon = canonicalTalle(item);
    if (!canon) return;
    const key = canon.toUpperCase();
    if (!unique.has(key)) unique.set(key, canon);
  });
  return [...unique.values()].sort((a, b) => {
    const ua = a.toUpperCase();
    const ub = b.toUpperCase();
    const ra = TALLE_RANK[ua];
    const rb = TALLE_RANK[ub];
    if (ra && rb) return ra - rb;
    if (ra) return -1;
    if (rb) return 1;
    const na = Number(ua), nb = Number(ub);
    if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
    return ua.localeCompare(ub, "es");
  });
}

export function esDelMesActual(fechaISO) {
  const d = new Date(fechaISO), hoy = new Date();
  return d.getFullYear() === hoy.getFullYear() && d.getMonth() === hoy.getMonth();
}

export function esDelDiaActual(fechaISO) {
  const d = new Date(fechaISO), hoy = new Date();
  return d.getFullYear() === hoy.getFullYear() &&
    d.getMonth() === hoy.getMonth() &&
    d.getDate() === hoy.getDate();
}

export function formatDateTime(fechaISO) {
  return new Date(fechaISO).toLocaleString("es-AR", {
    day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"
  });
}

export function formatDate(fechaISO) {
  return new Date(fechaISO).toLocaleDateString("es-AR");
}

export function cleanTitle(name) {
  return String(name || "")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .replace(/\s{2,}/g, " ")
    .trim();
}
