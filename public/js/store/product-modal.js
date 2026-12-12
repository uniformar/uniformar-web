import { fmt, escHtml, escAttr, waLink } from "../shared/format.js";
import { $, $$ } from "../shared/ui.js";
import { priceRange } from "../shared/stock.js";
import { addToCart } from "./cart.js";

export function closeProductModal(state) {
  const root = $("#modal-root");
  if (root) root.innerHTML = "";
  state.selected = null;
}

export function openProductModal(state, id, preselectedTalle = "") {
  const p = state.products.find((x) => x.id === id);
  if (!p) return;
  state.selected = p;

  const colores = p.colores || [];
  // Priorizar un color que tenga stock en el talle filtrado (o stock general)
  let initialColor = colores.find((c) =>
    (c.talles || []).some((t) => (!preselectedTalle || t.talle === preselectedTalle) && Number(t.stock) > 0)
  ) || colores[0] || null;
  state.selColor = initialColor;

  state.selTalle = null;
  if (initialColor && preselectedTalle) {
    const match = (initialColor.talles || []).find((t) => t.talle === preselectedTalle && Number(t.stock) > 0);
    if (match) state.selTalle = match.talle;
  }

  renderProductModal(state);
}

export function renderProductModal(state) {
  const p = state.selected;
  if (!p) return;

  const imgs = p.imagenes && p.imagenes.length ? p.imagenes : [];
  const mainImg = imgs[0] || "";

  const colorOpts = (p.colores || []).map((c) => `
    <span class="color-opt ${state.selColor && state.selColor.nombre === c.nombre ? "selected" : ""}"
      style="background:${escAttr(c.hex || "#ccc")}" data-color="${escAttr(c.nombre)}" title="${escAttr(c.nombre)}"></span>`
  ).join("");

  const talles = state.selColor ? state.selColor.talles || [] : [];
  const talleOpts = talles.map((t) => {
    const disabled = !t.stock || Number(t.stock) <= 0;
    const sel = state.selTalle === t.talle;
    return `<span class="talle-opt ${sel ? "selected" : ""} ${disabled ? "disabled" : ""}" data-talle="${disabled ? "" : escAttr(t.talle)}">${escHtml(t.talle)}</span>`;
  }).join("");

  const selTalleObj = talles.find((t) => t.talle === state.selTalle);
  const preciosOn = !(state.config && state.config.mostrarPrecios === false);
  const priceShown = !preciosOn
    ? "Consultar precio"
    : (selTalleObj ? fmt.format(Number(selTalleObj.precio || 0)) : priceRange(p, preciosOn));

  let stockMsg = "";
  if (selTalleObj) {
    const s = Number(selTalleObj.stock);
    stockMsg = s > 5
      ? `<span class="stock-msg ok">Disponible</span>`
      : `<span class="stock-msg low">¡Últimas ${s} unidades!</span>`;
  } else if (state.selColor) {
    stockMsg = `<span class="stock-msg">Elegí tu talle</span>`;
  }

  const c = state.config || {};
  const waText = `Hola! Me interesa el ${p.nombre}${state.selColor ? " color " + state.selColor.nombre : ""}${state.selTalle ? " talle " + state.selTalle : ""}. ¿Está disponible?`;
  const waHref = waLink(c.whatsapp, waText);
  const waDisabled = !state.selTalle;

  $("#modal-root").innerHTML = `
  <div class="modal-overlay" id="overlay">
    <div class="modal">
      <button class="modal-close" id="modal-close" type="button">✕</button>
      <div class="modal-gallery">
        <div class="main-img">${mainImg ? `<img id="main-img" src="${escAttr(mainImg)}" alt="${escAttr(p.nombre)}">` : '<span class="noimg">Sin foto todavía</span>'}</div>
        ${imgs.length > 1 ? `<div class="thumbs">${imgs.map((im, i) => `<img src="${escAttr(im)}" class="${i === 0 ? "active" : ""}" data-img="${escAttr(im)}" loading="lazy" alt="">`).join("")}</div>` : ""}
      </div>
      <div class="modal-body">
        <span class="cat">${escHtml(p.categoria || "")}</span>
        <h2>${escHtml(p.nombre)}</h2>
        <span class="price">${escHtml(priceShown)}</span>
        ${p.descripcion ? `<p class="desc">${escHtml(p.descripcion)}</p>` : ""}
        <div class="option-group">
          <label class="title">Color ${state.selColor ? "— " + escHtml(state.selColor.nombre) : ""}</label>
          <div class="color-options">${colorOpts || '<span class="stock-msg">Sin variantes cargadas</span>'}</div>
        </div>
        ${state.selColor ? `<div class="option-group"><label class="title">Talle</label><div class="talle-options">${talleOpts}</div>${stockMsg}</div>` : ""}
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button class="btn btn-outline" id="add-to-cart-btn" type="button" ${waDisabled ? 'disabled style="opacity:.5;cursor:not-allowed;"' : ""}>🛒 Agregar al carrito</button>
          <a class="btn btn-primary" href="${waDisabled ? "#" : escAttr(waHref)}" target="_blank" rel="noopener"
             ${waDisabled ? 'onclick="return false;" style="opacity:.5;cursor:not-allowed;"' : ""}>
            💬 Consultar por WhatsApp
          </a>
        </div>
      </div>
    </div>
  </div>`;

  $("#overlay").addEventListener("click", (e) => {
    if (e.target.id === "overlay") closeProductModal(state);
  });
  $("#modal-close").addEventListener("click", () => closeProductModal(state));

  const addBtn = $("#add-to-cart-btn");
  if (addBtn) {
    addBtn.addEventListener("click", () => {
      if (waDisabled) return;
      addToCart(state, p, state.selColor, selTalleObj);
    });
  }

  $$("[data-color]").forEach((el) => el.addEventListener("click", () => {
    state.selColor = p.colores.find((cc) => cc.nombre === el.getAttribute("data-color"));
    state.selTalle = null;
    renderProductModal(state);
  }));

  $$("[data-talle]").forEach((el) => el.addEventListener("click", () => {
    const t = el.getAttribute("data-talle");
    if (!t) return;
    state.selTalle = t;
    renderProductModal(state);
  }));

  $$("[data-img]").forEach((el) => el.addEventListener("click", () => {
    const main = $("#main-img");
    if (main) main.src = el.getAttribute("data-img");
    $$("[data-img]").forEach((t) => t.classList.remove("active"));
    el.classList.add("active");
  }));
}
