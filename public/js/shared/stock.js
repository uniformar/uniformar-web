import { fmt, norm, sortTalles } from "./format.js";

export function getProductTalles(p) {
  if (!p) return [];
  if (Array.isArray(p.talles)) return p.talles;
  const out = [];
  (p.colores || []).forEach((c) => {
    (c.talles || []).forEach((t) => out.push(t));
  });
  return out;
}

export function totalStock(p) {
  return getProductTalles(p).reduce((s, t) => s + (Number(t.stock) || 0), 0);
}

export function stockForTalle(p, talle) {
  if (!talle) return totalStock(p);
  const tNorm = String(talle).trim().toUpperCase();
  return getProductTalles(p).reduce(
    (s, t) => s + (String(t.talle || "").trim().toUpperCase() === tNorm ? (Number(t.stock) || 0) : 0),
    0
  );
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

export function matchesMetaFilters(p, { color = "", tela = "", cat = "" } = {}) {
  if (cat && p.categoria !== cat) return false;
  if (color) {
    const cFilter = norm(color);
    const matchesColor = norm(p.colorGrupo) === cFilter || norm(p.color) === cFilter;
    if (!matchesColor) return false;
  }
  if (tela && norm(p.tela) !== norm(tela)) return false;
  return true;
}

export function hasStockForFilter(p, { talle = "", color = "", tela = "", cat = "" } = {}) {
  if (!matchesMetaFilters(p, { color, tela, cat })) return false;
  const talles = getProductTalles(p);
  if (talle) {
    const tNorm = String(talle).trim().toUpperCase();
    return talles.some((t) => String(t.talle || "").trim().toUpperCase() === tNorm && Number(t.stock) > 0);
  }
  return talles.some((t) => Number(t.stock) > 0);
}

export function hasTalleDefined(p, talle) {
  if (!talle) return true;
  const tNorm = String(talle).trim().toUpperCase();
  return getProductTalles(p).some((t) => String(t.talle || "").trim().toUpperCase() === tNorm);
}

export function minPrice(p, talleFilter = "") {
  const talles = getProductTalles(p);
  if (talleFilter) {
    const tNorm = String(talleFilter).trim().toUpperCase();
    const match = talles.find((t) => String(t.talle || "").trim().toUpperCase() === tNorm && Number(t.precio) > 0);
    if (match) return Number(match.precio);
  }
  const avail = talles.filter((t) => Number(t.stock) > 0 && Number(t.precio) > 0).map((t) => Number(t.precio));
  const pool = avail.length ? avail : talles.filter((t) => Number(t.precio) > 0).map((t) => Number(t.precio));
  return pool.length ? Math.min(...pool) : Infinity;
}

export function hasOffer(p, talleFilter = "") {
  const talles = getProductTalles(p);
  const tNorm = talleFilter ? String(talleFilter).trim().toUpperCase() : "";
  return talles.some((t) => {
    if (tNorm && String(t.talle || "").trim().toUpperCase() !== tNorm) return false;
    return Number(t.stock) > 0 && Number(t.precioAnterior) > Number(t.precio) && Number(t.precio) > 0;
  });
}

export function getOfferInfo(p, talleFilter = "") {
  const talles = getProductTalles(p);
  const tNorm = talleFilter ? String(talleFilter).trim().toUpperCase() : "";
  let bestPct = 0;
  let refAnterior = 0;
  let refPrecio = 0;

  talles.forEach((t) => {
    if (tNorm && String(t.talle || "").trim().toUpperCase() !== tNorm) return;
    const st = Number(t.stock) || 0;
    const pr = Number(t.precio) || 0;
    const ant = Number(t.precioAnterior) || 0;
    if (st > 0 && pr > 0 && ant > pr) {
      const pct = Math.round(((ant - pr) / ant) * 100);
      if (pct > bestPct) {
        bestPct = pct;
        refAnterior = ant;
        refPrecio = pr;
      }
    }
  });

  return bestPct > 0 ? { pct: bestPct, precioAnterior: refAnterior, precio: refPrecio } : null;
}

export function isNewProduct(p, days = 21) {
  if (!p || !p.creadoEn) return false;
  const created = new Date(p.creadoEn).getTime();
  if (!Number.isFinite(created)) return false;
  const diffDays = (Date.now() - created) / (1000 * 60 * 60 * 24);
  return diffDays >= 0 && diffDays <= days;
}

export function priceRange(p, mostrarPrecios = true, talleFilter = "") {
  if (mostrarPrecios === false) return "Consultar precio";
  const talles = getProductTalles(p);
  if (talleFilter) {
    const tNorm = String(talleFilter).trim().toUpperCase();
    const match = talles.find((t) => String(t.talle || "").trim().toUpperCase() === tNorm && Number(t.precio) > 0);
    if (match) return fmt.format(Number(match.precio));
  }
  const avail = talles.filter((t) => Number(t.stock) > 0 && Number(t.precio) > 0).map((t) => Number(t.precio));
  const prices = avail.length ? avail : talles.filter((t) => Number(t.precio) > 0).map((t) => Number(t.precio));
  if (!prices.length) return "Consultar";
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? fmt.format(min) : `${fmt.format(min)} – ${fmt.format(max)}`;
}

export function getSiblingColors(products, product, { includeOutOfStock = false } = {}) {
  if (!product || !product.modeloBase) return [];
  const base = norm(product.modeloBase);
  if (!base) return [];
  const siblings = (products || []).filter((x) => {
    if (x.activo === false) return false;
    if (norm(x.modeloBase) !== base) return false;
    return includeOutOfStock || x.id === product.id || totalStock(x) > 0;
  });
  return siblings.length > 1 ? siblings : [];
}

export function getRelatedProducts(products, product, { talle = "", limit = 4 } = {}) {
  if (!product) return [];
  const baseNorm = norm(product.modeloBase || "");
  const catNorm = norm(product.categoria || "");
  const telaNorm = norm(product.tela || "");
  const tNorm = String(talle || "").trim().toUpperCase();

  const candidates = (products || []).filter((x) => {
    if (!x || x.id === product.id || x.activo === false) return false;
    if (totalStock(x) <= 0) return false;
    // Excluir hermanos exactos que ya se muestran en "Otros colores de este modelo"
    if (baseNorm && norm(x.modeloBase || "") === baseNorm) return false;
    return true;
  });

  const scored = candidates.map((x) => {
    let score = 0;
    if (catNorm && norm(x.categoria || "") === catNorm) score += 4;
    if (telaNorm && norm(x.tela || "") === telaNorm) score += 3;
    if (tNorm && stockForTalle(x, tNorm) > 0) score += 5;
    if (x.destacado) score += 1;
    return { x, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.x);
}
