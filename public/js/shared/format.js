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

export function uid(prefix = "p") {
  return prefix + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function waLink(number, text) {
  const n = (number || "").replace(/\D/g, "");
  return `https://wa.me/${n}${text ? "?text=" + encodeURIComponent(text) : ""}`;
}

const TALLE_RANK = {
  XXS: 1, XS: 2, S: 3, M: 4, L: 5, XL: 6, XXL: 7, "2XL": 7, "3XL": 8, XXXL: 8, "4XL": 9, "5XL": 10
};

export function sortTalles(list) {
  return [...list].sort((a, b) => {
    const ua = String(a || "").trim().toUpperCase();
    const ub = String(b || "").trim().toUpperCase();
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
