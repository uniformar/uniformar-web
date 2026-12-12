import { fmt, sortTalles } from "./format.js";

export function totalStock(p) {
  let s = 0;
  (p.colores || []).forEach((c) => {
    (c.talles || []).forEach((t) => {
      s += Number(t.stock) || 0;
    });
  });
  return s;
}

export function allTalles(p) {
  const set = new Set();
  (p.colores || []).forEach((c) => {
    (c.talles || []).forEach((t) => {
      if (t.talle) set.add(t.talle);
    });
  });
  return sortTalles([...set]);
}

export function availableTalles(p) {
  const set = new Set();
  (p.colores || []).forEach((c) => {
    (c.talles || []).forEach((t) => {
      if (t.talle && Number(t.stock) > 0) set.add(t.talle);
    });
  });
  return sortTalles([...set]);
}

export function hasStockForFilter(p, { talle = "", color = "" } = {}) {
  return (p.colores || []).some((c) => {
    if (color && c.nombre !== color) return false;
    return (c.talles || []).some((t) => {
      if (talle && t.talle !== talle) return false;
      return Number(t.stock) > 0;
    });
  });
}

export function minPrice(p) {
  const prices = [];
  (p.colores || []).forEach((c) => {
    (c.talles || []).forEach((t) => {
      if (t.precio && Number(t.stock) > 0) prices.push(Number(t.precio));
    });
  });
  if (!prices.length) {
    (p.colores || []).forEach((c) => {
      (c.talles || []).forEach((t) => {
        if (t.precio) prices.push(Number(t.precio));
      });
    });
  }
  return prices.length ? Math.min(...prices) : Infinity;
}

export function priceRange(p, mostrarPrecios = true) {
  if (mostrarPrecios === false) return "Consultar precio";
  const prices = [];
  (p.colores || []).forEach((c) => {
    (c.talles || []).forEach((t) => {
      if (t.precio && Number(t.stock) > 0) prices.push(Number(t.precio));
    });
  });
  if (!prices.length) {
    (p.colores || []).forEach((c) => {
      (c.talles || []).forEach((t) => {
        if (t.precio) prices.push(Number(t.precio));
      });
    });
  }
  if (!prices.length) return "Consultar";
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? fmt.format(min) : `${fmt.format(min)} – ${fmt.format(max)}`;
}
