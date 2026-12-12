import { fmt, escHtml, escAttr, waLink, sanitizeRichDescription } from "../shared/format.js";
import { $, $$ } from "../shared/ui.js";
import { getProductTalles, priceRange, getSiblingColors } from "../shared/stock.js";
import { addToCart } from "./cart.js";

function syncProductUrl(productId) {
  const url = new URL(location.href);
  if (productId) url.searchParams.set("p", productId);
  else url.searchParams.delete("p");
  history.replaceState(null, "", url.pathname + (url.search || "") + url.hash);
}

export function closeProductModal(state) {
  const root = $("#modal-root");
  if (root) root.innerHTML = "";
  if (state.selected) {
    state.selected = null;
    syncProductUrl(null);
  }
}

export function openProductModal(state, id, preselectedTalle = "") {
  const p = state.products.find((x) => x.id === id);
  if (!p) return;
  state.selected = p;
  syncProductUrl(p.id);

  const talles = getProductTalles(p);
  const disponibles = talles.filter((t) => Number(t.stock) > 0);
  state.selTalle = null;

  if (preselectedTalle) {
    const match = disponibles.find((t) => String(t.talle).toUpperCase() === String(preselectedTalle).toUpperCase());
    if (match) state.selTalle = match.talle;
  }
  if (!state.selTalle && disponibles.length === 1) {
    state.selTalle = disponibles[0].talle;
  }

  renderProductModal(state);
}

export function renderProductModal(state) {
  const p = state.selected;
  if (!p) return;

  const imgs = p.imagenes && p.imagenes.length ? p.imagenes : [];
  const mainImg = imgs[0] || "";
  const talles = getProductTalles(p);
  const siblings = getSiblingColors(state.products, p);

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
  const precioAntHtml = preciosOn && selTalleObj && Number(selTalleObj.precioAnterior) > Number(selTalleObj.precio)
    ? `<span style="font-size:.95rem;color:var(--muted);text-decoration:line-through;margin-left:8px;font-weight:500;">${fmt.format(selTalleObj.precioAnterior)}</span>`
    : "";

  let stockMsg = "";
  if (selTalleObj) {
    const s = Number(selTalleObj.stock);
    if (s === 1) stockMsg = `<span class="stock-msg low">¡Última unidad disponible!</span>`;
    else if (s <= 3) stockMsg = `<span class="stock-msg low">¡Últimas ${s} unidades!</span>`;
    else stockMsg = `<span class="stock-msg ok">Disponible en stock</span>`;
  } else {
    stockMsg = `<span class="stock-msg">Elegí tu talle</span>`;
  }

  const siblingsHtml = siblings.length
    ? `<div class="option-group">
        <label class="title">Otros colores de este modelo${p.color ? " — " + escHtml(p.color) : ""}</label>
        <div class="color-options">
          ${siblings.map((s) => `
            <span class="color-opt ${s.id === p.id ? "selected" : ""}"
              style="background:${escAttr(s.colorHex || "#05396C")}"
              data-sibling="${escAttr(s.id)}"
              title="${escAttr(s.color || s.nombre)}"></span>`).join("")}
        </div>
      </div>`
    : (p.color
      ? `<div style="display:flex;align-items:center;gap:8px;font-size:.88rem;color:var(--muted);">
          <span class="swatch-dot" style="background:${escAttr(p.colorHex || "#05396C")};width:16px;height:16px;"></span>
          <span>Color: <strong style="color:var(--ink);">${escHtml(p.color)}</strong></span>
          ${p.tela ? `<span>· Tela: <strong style="color:var(--ink);">${escHtml(p.tela)}</strong></span>` : ""}
        </div>`
      : (p.tela ? `<div style="font-size:.88rem;color:var(--muted);">Tela: <strong style="color:var(--ink);">${escHtml(p.tela)}</strong></div>` : ""));

  const descHtml = sanitizeRichDescription(p.descripcion);

  const c = state.config || {};
  const waText = `Hola! Me interesa el ${p.nombre}${state.selTalle ? " talle " + state.selTalle : ""}. ¿Está disponible?`;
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
      <div class="modal-body" style="padding:26px 26px 24px;gap:14px;">
        <div>
          <span class="cat">${escHtml(p.categoria || "")}${p.tela ? " · " + escHtml(p.tela) : ""}</span>
          <h2 style="margin-top:2px;">${escHtml(p.nombre)}</h2>
          <span class="price" style="display:inline-block;margin-top:4px;">${escHtml(priceShown)}${precioAntHtml}</span>
        </div>

        ${siblingsHtml}

        <div class="option-group">
          <label class="title">Talle</label>
          <div class="talle-options">${talleOpts || '<span class="stock-msg">Sin talles cargados</span>'}</div>
          ${stockMsg}
        </div>

        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <a class="btn btn-primary" style="flex:1 1 200px;${waDisabled ? "opacity:.5;cursor:not-allowed;" : ""}" href="${waDisabled ? "#" : escAttr(waHref)}" target="_blank" rel="noopener"
             ${waDisabled ? 'onclick="return false;"' : ""}>
            💬 Consultar por WhatsApp
          </a>
          <button class="btn btn-outline" id="add-to-cart-btn" type="button" style="flex:1 1 170px;${waDisabled ? "opacity:.5;cursor:not-allowed;" : ""}" ${waDisabled ? "disabled" : ""}>🛒 Agregar al carrito</button>
        </div>

        ${descHtml ? `<div class="desc desc-rich">${descHtml}</div>` : ""}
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
      addToCart(state, p, selTalleObj);
    });
  }

  $$("[data-sibling]").forEach((el) => el.addEventListener("click", () => {
    const sid = el.getAttribute("data-sibling");
    if (sid && sid !== p.id) openProductModal(state, sid, state.selTalle || "");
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
