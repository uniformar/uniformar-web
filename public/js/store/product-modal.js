import { fmt, escHtml, escAttr, waLink, sanitizeRichDescription, canonicalTalle, cleanTitle } from "../shared/format.js";
import { $, $$, toast } from "../shared/ui.js";
import {
  getProductTalles,
  totalStock,
  priceRange,
  getSiblingColors,
  getRelatedProducts,
  availableTalles
} from "../shared/stock.js";
import { addToCart } from "./cart.js";
import { isFavorite, toggleFavorite } from "./favorites.js";

const SIZE_GUIDE_ROWS = [
  { talle: "XS", busto: "82 – 86", cintura: "64 – 68", cadera: "88 – 92" },
  { talle: "S", busto: "86 – 92", cintura: "68 – 74", cadera: "92 – 98" },
  { talle: "M", busto: "92 – 98", cintura: "74 – 80", cadera: "98 – 104" },
  { talle: "L", busto: "98 – 106", cintura: "80 – 88", cadera: "104 – 112" },
  { talle: "XL", busto: "106 – 114", cintura: "88 – 96", cadera: "112 – 120" },
  { talle: "2XL", busto: "114 – 122", cintura: "96 – 104", cadera: "120 – 128" },
  { talle: "3XL", busto: "122 – 130", cintura: "104 – 112", cadera: "128 – 136" },
  { talle: "4XL", busto: "130 – 138", cintura: "112 – 120", cadera: "136 – 144" },
  { talle: "5XL", busto: "138 – 146", cintura: "120 – 128", cadera: "144 – 152" },
  { talle: "6XL", busto: "146 – 154", cintura: "128 – 136", cadera: "152 – 160" }
];

let onFavChangeCallback = null;

export function setModalFavoriteCallback(fn) {
  onFavChangeCallback = fn;
}

function attachHorizontalSwipe(el, onSwipeLeft, onSwipeRight) {
  if (!el) return;
  let startX = 0;
  let startY = 0;
  el.addEventListener("touchstart", (e) => {
    if (!e.touches || e.touches.length !== 1) return;
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
  }, { passive: true });
  el.addEventListener("touchend", (e) => {
    if (!e.changedTouches || !e.changedTouches.length) return;
    const dx = e.changedTouches[0].clientX - startX;
    const dy = e.changedTouches[0].clientY - startY;
    if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) onSwipeLeft();
      else onSwipeRight();
    }
  }, { passive: true });
}

function syncProductUrl(productId) {
  const url = new URL(location.href);
  if (productId) url.searchParams.set("p", productId);
  else url.searchParams.delete("p");
  history.replaceState(null, "", url.pathname + (url.search || "") + url.hash);
}

function buildProductShareUrl(productId) {
  const url = new URL(location.origin + location.pathname);
  url.searchParams.set("p", productId);
  return url.toString();
}

export function closeLightbox(state) {
  const lb = $("#lightbox-root");
  if (lb) lb.innerHTML = "";
  state.lightboxOpen = false;
}

function openSingleImageLightbox(state, imgUrl, caption) {
  const lb = $("#lightbox-root");
  if (!lb || !imgUrl) return;
  state.lightboxOpen = true;
  lb.innerHTML = `
    <div class="lightbox-overlay" id="lb-overlay">
      <button class="lightbox-close" id="lb-close" type="button" aria-label="Cerrar zoom">✕</button>
      <figure class="lightbox-stage">
        <img src="${escAttr(imgUrl)}" alt="${escAttr(caption)}">
        <figcaption>${escHtml(caption)}</figcaption>
      </figure>
    </div>`;
  $("#lb-overlay").addEventListener("click", (e) => {
    if (e.target.id === "lb-overlay") closeLightbox(state);
  });
  $("#lb-close").addEventListener("click", () => closeLightbox(state));
}

function openLightbox(state) {
  const p = state.selected;
  if (!p) return;
  const imgs = p.imagenes && p.imagenes.length ? p.imagenes : [];
  if (!imgs.length) return;

  state.lightboxOpen = true;
  const idx = Math.min(Math.max(0, state.galleryIndex), imgs.length - 1);
  const lb = $("#lightbox-root");
  if (!lb) return;

  lb.innerHTML = `
    <div class="lightbox-overlay" id="lb-overlay">
      <button class="lightbox-close" id="lb-close" type="button" aria-label="Cerrar zoom">✕</button>
      ${imgs.length > 1 ? `<button class="lightbox-nav lightbox-nav--prev" id="lb-prev" type="button" aria-label="Anterior">‹</button>` : ""}
      <figure class="lightbox-stage" id="lb-stage">
        <img src="${escAttr(imgs[idx])}" alt="${escAttr(p.nombre)}">
        <figcaption>${escHtml(p.nombre)}${imgs.length > 1 ? ` · ${idx + 1} / ${imgs.length}` : ""}</figcaption>
      </figure>
      ${imgs.length > 1 ? `<button class="lightbox-nav lightbox-nav--next" id="lb-next" type="button" aria-label="Siguiente">›</button>` : ""}
    </div>`;

  const goPrev = () => {
    state.galleryIndex = (idx - 1 + imgs.length) % imgs.length;
    renderProductModal(state);
    openLightbox(state);
  };
  const goNext = () => {
    state.galleryIndex = (idx + 1) % imgs.length;
    renderProductModal(state);
    openLightbox(state);
  };

  $("#lb-overlay").addEventListener("click", (e) => {
    if (e.target.id === "lb-overlay") closeLightbox(state);
  });
  $("#lb-close").addEventListener("click", () => closeLightbox(state));
  const prev = $("#lb-prev");
  const next = $("#lb-next");
  if (prev) prev.addEventListener("click", goPrev);
  if (next) next.addEventListener("click", goNext);
  if (imgs.length > 1) attachHorizontalSwipe($("#lb-stage"), goNext, goPrev);
}

export function closeProductModal(state) {
  closeLightbox(state);
  const root = $("#modal-root");
  if (root) root.innerHTML = "";
  document.body.classList.remove("modal-open");
  if (state.selected) {
    state.selected = null;
    state.showSizeGuide = false;
    syncProductUrl(null);
  }
}

export function openProductModal(state, id, preselectedTalle = "") {
  const p = state.products.find((x) => x.id === id);
  if (!p) return;

  state.selected = p;
  state.galleryIndex = 0;
  state.showSizeGuide = false;
  syncProductUrl(p.id);
  document.body.classList.add("modal-open");

  const talles = getProductTalles(p);
  const disponibles = talles.filter((t) => Number(t.stock) > 0);
  state.selTalle = null;

  if (preselectedTalle) {
    const target = canonicalTalle(preselectedTalle).toUpperCase();
    const match = disponibles.find((t) => canonicalTalle(t.talle).toUpperCase() === target);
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
  const idx = Math.min(Math.max(0, state.galleryIndex || 0), Math.max(0, imgs.length - 1));
  const mainImg = imgs[idx] || "";
  const talles = getProductTalles(p);
  const hasAnyStock = totalStock(p) > 0;
  const fav = isFavorite(state, p.id);
  const c = state.config || {};

  const siblings = getSiblingColors(state.products, p, {
    includeOutOfStock: !!(state.filters && state.filters.incluirAgotados)
  });

  const talleOpts = talles
    .map((t) => {
      const disabled = !t.stock || Number(t.stock) <= 0;
      const sel = state.selTalle === t.talle;
      return `<button type="button" class="talle-opt ${sel ? "selected" : ""} ${disabled ? "disabled" : ""}" data-talle="${disabled ? "" : escAttr(t.talle)}" ${disabled ? "disabled" : ""}>${escHtml(t.talle)}</button>`;
    })
    .join("");

  const selTalleObj = talles.find((t) => t.talle === state.selTalle);
  const preciosOn = !(c && c.mostrarPrecios === false);
  const priceShown = !preciosOn
    ? "Consultar precio"
    : selTalleObj
      ? fmt.format(Number(selTalleObj.precio || 0))
      : priceRange(p, preciosOn);

  const hasStrike = preciosOn && selTalleObj && Number(selTalleObj.precioAnterior) > Number(selTalleObj.precio);
  const discountPct = hasStrike
    ? Math.round(((selTalleObj.precioAnterior - selTalleObj.precio) / selTalleObj.precioAnterior) * 100)
    : 0;
  const precioAntHtml = hasStrike
    ? `<span class="modal-price-old">${fmt.format(selTalleObj.precioAnterior)}</span><span class="modal-price-off">-${discountPct}%</span>`
    : "";

  let stockMsg = "";
  if (!hasAnyStock) {
    stockMsg = `<span class="stock-msg oos">Sin stock en este momento · Consultanos cuándo vuelve a ingresar</span>`;
  } else if (selTalleObj) {
    const s = Number(selTalleObj.stock);
    if (s === 1) stockMsg = `<span class="stock-msg low">¡Última unidad disponible en talle ${escHtml(selTalleObj.talle)}!</span>`;
    else if (s <= 3) stockMsg = `<span class="stock-msg low">Quedan solo ${s} unidades en talle ${escHtml(selTalleObj.talle)}</span>`;
    else stockMsg = `<span class="stock-msg ok">Disponible para entrega inmediata</span>`;
  } else {
    stockMsg = `<span class="stock-msg">Elegí tu talle para consultar o agregar al carrito</span>`;
  }

  const siblingsHtml = siblings.length
    ? `<div class="option-group">
        <label class="title">Otros colores de este modelo ${p.color ? "— " + escHtml(p.color) : ""}</label>
        <div class="sibling-list">
          ${siblings
            .map((s) => {
              const sImg = (s.imagenes && s.imagenes[0]) || "";
              const isCurrent = s.id === p.id;
              return `
              <button type="button" class="sibling-card ${isCurrent ? "is-active" : ""}" data-sibling="${escAttr(s.id)}" title="${escAttr(s.color || s.nombre)}">
                <span class="sibling-thumb">
                  ${sImg ? `<img src="${escAttr(sImg)}" alt="">` : `<span class="sibling-swatch-fill" style="background:${escAttr(s.colorHex || "#05396C")}"></span>`}
                </span>
                <span class="sibling-name">${escHtml(s.color || s.nombre)}</span>
              </button>`;
            })
            .join("")}
        </div>
      </div>`
    : p.color || p.tela
      ? `<div class="modal-specs-row">
          ${p.color ? `<span class="spec-pill"><span class="swatch-dot" style="background:${escAttr(p.colorHex || "#05396C")}"></span>${escHtml(p.color)}</span>` : ""}
          ${p.tela ? `<span class="spec-pill">Tela: ${escHtml(p.tela)}</span>` : ""}
        </div>`
      : "";

  const guideNote = c.guiaTallesNota || "¿Dudás entre dos talles? Escribinos por WhatsApp con tu altura y peso y te asesoramos al toque.";
  const sizeGuideHtml = state.showSizeGuide
    ? `<div class="size-guide-box">
        ${c.guiaTallesImg
          ? `<div class="size-guide-head">
              <strong>Guía de talles</strong>
              <span>Tocá la imagen para ampliar</span>
            </div>
            <img src="${escAttr(c.guiaTallesImg)}" id="size-guide-zoom-img" alt="Guía de talles" style="width:100%;border-radius:8px;cursor:zoom-in;border:1px solid var(--store-border);">`
          : `<div class="size-guide-head">
              <strong>Guía orientativa de talles (cm)</strong>
              <span>Medidas corporales aproximadas</span>
            </div>
            <div style="overflow-x:auto;">
              <table class="size-guide-table">
                <thead><tr><th>Talle</th><th>Busto / Pecho</th><th>Cintura</th><th>Cadera</th></tr></thead>
                <tbody>
                  ${SIZE_GUIDE_ROWS.map((r) => `<tr><td><strong>${r.talle}</strong></td><td>${r.busto}</td><td>${r.cintura}</td><td>${r.cadera}</td></tr>`).join("")}
                </tbody>
              </table>
            </div>`}
        <p class="size-guide-note">${escHtml(guideNote)}</p>
      </div>`
    : "";

  const descHtml = sanitizeRichDescription(p.descripcion);
  const shareUrl = buildProductShareUrl(p.id);

  let waHref = "#";
  let waLabel = "💬 Consultar por WhatsApp";
  let ctaDisabled = false;

  if (!hasAnyStock) {
    const restockMsg = `Hola! Vi el ${p.nombre} sin stock en la web (${shareUrl}). ¿Sabés cuándo vuelve a ingresar?`;
    waHref = waLink(c.whatsapp, restockMsg);
    waLabel = "💬 Consultar reposición por WhatsApp";
    ctaDisabled = false;
  } else {
    ctaDisabled = !state.selTalle;
    const pricePart = preciosOn && selTalleObj ? ` (${fmt.format(selTalleObj.precio)})` : "";
    const waText = `Hola! Me interesa el ${p.nombre}${state.selTalle ? " talle " + state.selTalle : ""}${pricePart}. ¿Está disponible?\n${shareUrl}`;
    waHref = waLink(c.whatsapp, waText);
  }

  const related = getRelatedProducts(state.products, p, {
    talle: state.selTalle || (state.filters && state.filters.talle) || "",
    limit: 4
  });

  const relatedHtml = related.length
    ? `<div class="modal-related">
        <h3>También te puede interesar</h3>
        <div class="related-grid">
          ${related
            .map((r) => {
              const rImg = (r.imagenes && r.imagenes[0]) || "";
              const rTalles = availableTalles(r).slice(0, 4).join(" · ");
              return `
              <button type="button" class="related-card" data-open-related="${escAttr(r.id)}">
                <span class="related-thumb">${rImg ? `<img src="${escAttr(rImg)}" alt="${escAttr(r.nombre)}" loading="lazy">` : "Sin foto"}</span>
                <span class="related-info">
                  <strong class="related-title">${escHtml(cleanTitle(r.nombre))}</strong>
                  <span class="related-sizes">${escHtml(rTalles)}</span>
                  <span class="related-price">${escHtml(priceRange(r, preciosOn))}</span>
                </span>
              </button>`;
            })
            .join("")}
        </div>
      </div>`
    : "";

  $("#modal-root").innerHTML = `
  <div class="modal-overlay" id="overlay">
    <div class="modal modal--product">
      <div class="modal-top-actions">
        <button class="modal-icon-btn ${fav ? "is-fav" : ""}" id="modal-fav" type="button" title="${fav ? "Quitar de favoritos" : "Guardar en favoritos"}" aria-label="Favorito">
          ${fav ? "♥" : "♡"}
        </button>
        <button class="modal-icon-btn" id="modal-share" type="button" title="Compartir producto" aria-label="Compartir producto">
          <svg viewBox="0 0 448 512" aria-hidden="true"><path d="M352 224c53 0 96-43 96-96s-43-96-96-96s-96 43-96 96c0 4 .2 8 .7 11.9l-94.1 47C145.4 170.2 121.9 160 96 160c-53 0-96 43-96 96s43 96 96 96c25.9 0 49.4-10.2 66.6-26.9l94.1 47c-.5 3.9-.7 7.8-.7 11.9c0 53 43 96 96 96s96-43 96-96s-43-96-96-96c-25.9 0-49.4 10.2-66.6 26.9l-94.1-47c.5-3.9 .7-7.8 .7-11.9s-.2-8-.7-11.9l94.1-47C302.6 213.8 326.1 224 352 224z"/></svg>
        </button>
        <button class="modal-icon-btn" id="modal-close" type="button" title="Cerrar" aria-label="Cerrar">✕</button>
      </div>

      <div class="modal-main-grid">
        <div class="modal-gallery">
          <div class="main-img ${mainImg ? "is-zoomable" : ""}" id="main-img-stage">
            ${mainImg ? `<img id="main-img" src="${escAttr(mainImg)}" alt="${escAttr(p.nombre)}">` : '<span class="noimg">Sin foto todavía</span>'}
            ${mainImg ? '<span class="zoom-hint">Ampliar foto</span>' : ""}
            ${imgs.length > 1 ? `
              <button class="gallery-arrow gallery-arrow--prev" id="gal-prev" type="button" aria-label="Foto anterior">‹</button>
              <button class="gallery-arrow gallery-arrow--next" id="gal-next" type="button" aria-label="Foto siguiente">›</button>
              <span class="gallery-counter">${idx + 1} / ${imgs.length}</span>` : ""}
          </div>
          ${imgs.length > 1 ? `<div class="thumbs">${imgs.map((im, i) => `<img src="${escAttr(im)}" class="${i === idx ? "active" : ""}" data-img-idx="${i}" loading="lazy" alt="">`).join("")}</div>` : ""}
        </div>

        <div class="modal-body modal-body--product">
          <div>
            <span class="cat">${escHtml(p.categoria || "")}${p.tela ? " · " + escHtml(p.tela) : ""}</span>
            <h2 style="margin-top:4px;">${escHtml(cleanTitle(p.nombre))}</h2>
            <div class="modal-price-row">
              <span class="price">${escHtml(priceShown)}</span>${precioAntHtml}
            </div>
          </div>

          ${siblingsHtml}

          <div class="option-group">
            <div class="option-head">
              <label class="title" style="margin:0;">Talle</label>
              <button type="button" class="size-guide-trigger" id="toggle-size-guide">
                ${state.showSizeGuide ? "Ocultar guía de talles" : "Guía de talles"}
              </button>
            </div>
            <div class="talle-options">${talleOpts || '<span class="stock-msg">Sin talles cargados</span>'}</div>
            ${stockMsg}
            ${sizeGuideHtml}
          </div>

          <div class="modal-cta-row">
            <a class="btn btn-primary modal-cta-wa ${ctaDisabled ? "is-disabled" : ""}" href="${ctaDisabled ? "#" : escAttr(waHref)}" target="_blank" rel="noopener"
               ${ctaDisabled ? 'onclick="return false;" aria-disabled="true"' : ""}>
              ${escHtml(waLabel)}
            </a>
            ${hasAnyStock ? `
              <button class="btn btn-outline modal-cta-cart" id="add-to-cart-btn" type="button" ${ctaDisabled ? "disabled" : ""}>
                Agregar al carrito
              </button>` : ""}
          </div>

          ${c.mensajeEnvios || c.metodosPago ? `
            <div class="modal-trust-strip">
              ${c.mensajeEnvios ? `<span><strong>Envíos:</strong> ${escHtml(c.mensajeEnvios)}</span>` : ""}
              ${c.metodosPago ? `<span><strong>Pagos:</strong> ${escHtml(c.metodosPago)}</span>` : ""}
            </div>` : ""}

          ${descHtml ? `<div class="desc desc-rich">${descHtml}</div>` : ""}
        </div>
      </div>

      ${relatedHtml}
    </div>
  </div>`;

  $("#overlay").addEventListener("click", (e) => {
    if (e.target.id === "overlay") closeProductModal(state);
  });
  $("#modal-close").addEventListener("click", () => closeProductModal(state));

  $("#modal-fav").addEventListener("click", () => {
    toggleFavorite(state, p.id, p.nombre);
    renderProductModal(state);
    if (typeof onFavChangeCallback === "function") onFavChangeCallback();
  });

  $("#modal-share").addEventListener("click", async () => {
    const shareData = {
      title: `${p.nombre} · ${c.nombreTienda || "UniformAR"}`,
      text: `Mirá este modelo en ${c.nombreTienda || "UniformAR"}: ${p.nombre}`,
      url: shareUrl
    };
    if (navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast("Link del producto copiado ✓");
    } catch (e) {
      toast("No se pudo copiar el link.", true);
    }
  });

  const stage = $("#main-img-stage");
  if (mainImg && stage) {
    stage.addEventListener("click", (e) => {
      if (e.target.closest(".gallery-arrow")) return;
      openLightbox(state);
    });
  }

  const goPrev = () => {
    state.galleryIndex = (idx - 1 + imgs.length) % imgs.length;
    renderProductModal(state);
  };
  const goNext = () => {
    state.galleryIndex = (idx + 1) % imgs.length;
    renderProductModal(state);
  };

  const prevBtn = $("#gal-prev");
  const nextBtn = $("#gal-next");
  if (prevBtn) prevBtn.addEventListener("click", goPrev);
  if (nextBtn) nextBtn.addEventListener("click", goNext);
  if (imgs.length > 1) attachHorizontalSwipe(stage, goNext, goPrev);

  $$("[data-img-idx]").forEach((el) =>
    el.addEventListener("click", () => {
      state.galleryIndex = +el.getAttribute("data-img-idx");
      renderProductModal(state);
    })
  );

  const guideBtn = $("#toggle-size-guide");
  if (guideBtn) {
    guideBtn.addEventListener("click", () => {
      state.showSizeGuide = !state.showSizeGuide;
      renderProductModal(state);
    });
  }

  const guideImg = $("#size-guide-zoom-img");
  if (guideImg) {
    guideImg.addEventListener("click", () => {
      openSingleImageLightbox(state, c.guiaTallesImg, "Guía de talles · " + (c.nombreTienda || "UniformAR"));
    });
  }

  const addBtn = $("#add-to-cart-btn");
  if (addBtn) {
    addBtn.addEventListener("click", () => {
      if (ctaDisabled || !selTalleObj) return;
      addToCart(state, p, selTalleObj);
    });
  }

  $$("[data-sibling]").forEach((el) =>
    el.addEventListener("click", () => {
      const sid = el.getAttribute("data-sibling");
      if (sid && sid !== p.id) openProductModal(state, sid, state.selTalle || "");
    })
  );

  $$("[data-talle]").forEach((el) =>
    el.addEventListener("click", () => {
      const t = el.getAttribute("data-talle");
      if (!t) return;
      state.selTalle = t;
      renderProductModal(state);
    })
  );

  $$("[data-open-related]").forEach((el) =>
    el.addEventListener("click", () => {
      const rid = el.getAttribute("data-open-related");
      if (rid) openProductModal(state, rid, state.selTalle || (state.filters && state.filters.talle) || "");
    })
  );
}
