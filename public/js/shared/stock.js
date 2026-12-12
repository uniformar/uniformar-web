import { fmt, norm, sortTalles } from "./format.js";

export function getProductTalles(p) {
  if (!p) return [];
  if (Array.isArray(p.talles)) return p.talles;
  // Fallback defensivo si llega algún objeto v1
  const out = [];
  (p.colores || []).forEach((c) => {
    (c.talles || []).forEach((t) => out.push(t));
  });
  return out;
}

export function totalStock(p) {
  return getProductTalles(p).reduce((s, t) => s + (Number(t.stock) || 0), 0);
}

export function allTalles(p) {
  const set = new Set();
  getProductTalles(p).forEach((t) => {
    if (t.talle) set.add(t.talle);
  });
  return sortTalles([...set]);
}

export function availableTalles(p) {
  const set = new Set();
  getProductTalles(p).forEach((t) => {
    if (t.talle && Number(t.stock) > 0) set.add(t.talle);
  });
  return sortTalles([...set]);
}

export function hasStockForFilter(p, { talle = "", color = "", tela = "" } = {}) {
  if (color) {
    const cFilter = norm(color);
    const matchesColor = norm(p.colorGrupo) === cFilter || norm(p.color) === cFilter;
    if (!matchesColor) return false;
  }
  if (tela && norm(p.tela) !== norm(tela)) return false;

  const talles = getProductTalles(p);
  if (talle) {
    const tNorm = String(talle).trim().toUpperCase();
    return talles.some((t) => String(t.talle).trim().toUpperCase() === tNorm && Number(t.stock) > 0);
  }
  return talles.some((t) => Number(t.stock) > 0);
}

export function minPrice(p) {
  const talles = getProductTalles(p);
  const avail = talles.filter((t) => Number(t.stock) > 0 && Number(t.precio) > 0).map((t) => Number(t.precio));
  const pool = avail.length ? avail : talles.filter((t) => Number(t.precio) > 0).map((t) => Number(t.precio));
  return pool.length ? Math.min(...pool) : Infinity;
}

export function hasOffer(p) {
  return getProductTalles(p).some(
    (t) => Number(t.stock) > 0 && Number(t.precioAnterior) > Number(t.precio) && Number(t.precio) > 0
  );
}

export function priceRange(p, mostrarPrecios = true) {
  if (mostrarPrecios === false) return "Consultar precio";
  const talles = getProductTalles(p);
  const avail = talles.filter((t) => Number(t.stock) > 0 && Number(t.precio) > 0).map((t) => Number(t.precio));
  const prices = avail.length ? avail : talles.filter((t) => Number(t.precio) > 0).map((t) => Number(t.precio));
  if (!prices.length) return "Consultar";
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? fmt.format(min) : `${fmt.format(min)} – ${fmt.format(max)}`;
}

export function getSiblingColors(products, product) {
  if (!product || !product.modeloBase) return [];
  const base = norm(product.modeloBase);
  if (!base) return [];
  const siblings = (products || []).filter(
    (x) => x.activo !== false && norm(x.modeloBase) === base && totalStock(x) > 0
  );
  return siblings.length > 1 ? siblings : [];
}
