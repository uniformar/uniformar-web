import { fmt, escHtml, escAttr, canonicalTalle, waLink, cleanTitle } from "../shared/format.js";
import { $, $$ } from "../shared/ui.js";
import {
  totalStock,
  stockForTalle,
  availableTalles,
  priceRange,
  getOfferInfo
} from "../shared/stock.js";
import { storeState, resetFiltersState } from "./state.js";
import { isFavorite, toggleFavorite } from "./favorites.js";

function cardHtml(p) {
  const f = storeState.filters;
  const imgs = p.imagenes || [];
  const mainImg = imgs[0] || "";
  const hoverImg = imgs[1] || "";
  const preciosOn = !(storeState.config && storeState.config.mostrarPrecios === false);

  const avail = availableTalles(p);
  const stockTotal = totalStock(p);
  const stockInTalle = f.talle ? stockForTalle(p, f.talle) : stockTotal;
  const isOut = stockInTalle <= 0;

  const offer = !isOut ? getOfferInfo(p, f.talle) : null;
  const isLastUnit = !isOut && stockInTalle === 1;
  const isNew = !isOut && p.nuevo === true;
  const fav = isFavorite(storeState, p.id);

  // Máximo 1 sola etiqueta limpia sobre la foto para no tapar la prenda
  let topBadge = "";
  if (isOut) {
    topBadge = '<span class="card-badge card-badge--oos">Sin stock</span>';
  } else if (offer) {
    topBadge = `<span class="card-badge card-badge--offer">-${offer.pct}%</span>`;
  } else if (p.destacado) {
    topBadge = '<span class="card-badge card-badge--featured">Destacado</span>';
  } else if (isNew) {
    topBadge = '<span class="card-badge card-badge--new">Nuevo</span>';
  }

  const fTalleNorm = f.talle ? canonicalTalle(f.talle).toUpperCase() : "";
  const sizeChips = avail.length
    ? avail
        .slice(0, 6)
        .map((t) => {
          const active = fTalleNorm && canonicalTalle(t).toUpperCase() === fTalleNorm;
          return `<span class="card-size-chip ${active ? "is-active" : ""}">${escHtml(t)}</span>`;
        })
        .join("") + (avail.length > 6 ? `<span class="card-size-chip">+${avail.length - 6}</span>` : "")
    : `<span class="card-size-chip is-empty">Consultar reposición</span>`;

  const lastUnitNote = isLastUnit
    ? `<span class="card-last-note">${f.talle ? "Último en " + escHtml(f.talle) : "Última unidad"}</span>`
    : "";

  const priceHtml = preciosOn && offer
    ? `<span class="price-now">${fmt.format(offer.precio)}</span><span class="price-old">${fmt.format(offer.precioAnterior)}</span>`
    : `<span class="price-now">${escHtml(priceRange(p, preciosOn, f.talle))}</span>`;

  return `
  <article class="product-card ${isOut ? "is-oos" : ""} ${hoverImg ? "has-alt-img" : ""}" data-open="${escAttr(p.id)}" tabindex="0" role="button" aria-label="${escAttr(p.nombre)}">
    <div class="product-card__media">
      ${topBadge ? `<div class="card-badges">${topBadge}</div>` : ""}
      <button type="button" class="card-fav-btn ${fav ? "is-fav" : ""}" data-fav-toggle="${escAttr(p.id)}" aria-label="${fav ? "Quitar de favoritos" : "Guardar en favoritos"}" title="${fav ? "Quitar de favoritos" : "Guardar en favoritos"}">
        ${fav ? "♥" : "♡"}
      </button>
      ${mainImg ? `<img class="img-main" src="${escAttr(mainImg)}" alt="${escAttr(p.nombre)}" loading="lazy">` : '<span class="noimg">Sin foto todavía</span>'}
      ${hoverImg ? `<img class="img-hover" src="${escAttr(hoverImg)}" alt="" loading="lazy" aria-hidden="true">` : ""}
    </div>
    <div class="product-card__body">
      <div class="product-card__meta">
        <span class="cat">${escHtml(p.categoria || "Uniforme")}</span>
        ${p.tela ? `<span class="tela-tag">${escHtml(p.tela)}</span>` : ""}
      </div>
      <h3 class="product-card__title">${escHtml(cleanTitle(p.nombre))}</h3>
      ${p.color ? `
        <div class="product-card__color">
          <span class="swatch-dot" style="background:${escAttr(p.colorHex || "#05396C")}"></span>
          <span>${escHtml(p.color)}</span>
        </div>` : ""}
      <div class="card-sizes" aria-label="Talles disponibles">${sizeChips}</div>
      ${lastUnitNote}
      <div class="product-card__price">${priceHtml}</div>
    </div>
  </article>`;
}

function buildEmptyWaMessage(f) {
  const parts = [];
  if (f.talle) parts.push(`talle ${f.talle}`);
  if (f.cat) parts.push(f.cat.toLowerCase());
  if (f.color) parts.push(`color ${f.color.toLowerCase()}`);
  if (f.tela) parts.push(`en tela ${f.tela}`);
  if (f.q.trim()) parts.push(`"${f.q.trim()}"`);
  const detail = parts.length ? parts.join(", ") : "un modelo puntual";
  return `¡Hola! Busqué ${detail} en la web y no vi stock disponible. ¿Sabés cuándo ingresa reposición?`;
}

export function renderCatalog({ onOpenProduct, onResetFilters, onEnableOutOfStock, onFavoriteChange }) {
  const el = $("#grid-container");
  if (!el) return;

  if (!storeState.products.length) {
    el.innerHTML = `
      <div class="empty-state">
        <h3>Estamos preparando el catálogo</h3>
        <p>Muy pronto vas a poder ver todos los modelos disponibles acá.</p>
      </div>`;
    return;
  }

  if (!storeState.filtered.length) {
    const f = storeState.filters;
    const talleHint = f.talle ? ` en talle <strong>${escHtml(f.talle)}</strong>` : "";
    const waHref = waLink((storeState.config && storeState.config.whatsapp) || "", buildEmptyWaMessage(f));

    el.innerHTML = `
      <div class="empty-state">
        <h3>No encontramos modelos disponibles${talleHint}</h3>
        <p>Podés probar con otro filtro o consultarnos directo por WhatsApp cuándo ingresa reposición.</p>
        <div class="empty-state__actions">
          <a class="btn btn-primary btn-sm" href="${escAttr(waHref)}" target="_blank" rel="noopener">💬 Consultar por WhatsApp</a>
          <button class="btn btn-navy btn-sm" id="empty-reset-btn" type="button">Ver todo lo disponible</button>
          ${!f.incluirAgotados ? `<button class="btn btn-outline btn-sm" id="empty-oos-btn" type="button">Ver también agotados</button>` : ""}
        </div>
      </div>`;

    const resetBtn = $("#empty-reset-btn", el);
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        resetFiltersState();
        onResetFilters();
      });
    }
    const oosBtn = $("#empty-oos-btn", el);
    if (oosBtn) {
      oosBtn.addEventListener("click", () => {
        storeState.filters.incluirAgotados = true;
        onEnableOutOfStock();
      });
    }
    return;
  }

  el.innerHTML = `<div class="catalog-grid">${storeState.filtered.map(cardHtml).join("")}</div>`;

  const activeTalle = storeState.filters.talle;

  $$("[data-fav-toggle]", el).forEach((btn) =>
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const id = btn.getAttribute("data-fav-toggle");
      const p = storeState.products.find((x) => x.id === id);
      toggleFavorite(storeState, id, p ? p.nombre : "");
      if (typeof onFavoriteChange === "function") onFavoriteChange();
    })
  );

  $$("[data-open]", el).forEach((card) => {
    const open = () => onOpenProduct(card.getAttribute("data-open"), activeTalle);
    card.addEventListener("click", open);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        open();
      }
    });
  });
}
