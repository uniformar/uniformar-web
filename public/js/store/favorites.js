import { escHtml, escAttr, waLink } from "../shared/format.js";
import { $, $$, toast } from "../shared/ui.js";
import { availableTalles, priceRange, totalStock } from "../shared/stock.js";

const FAV_KEY = "uniformar_favs";

export function loadFavorites() {
  try {
    const raw = JSON.parse(localStorage.getItem(FAV_KEY) || "[]");
    return Array.isArray(raw) ? [...new Set(raw.filter(Boolean))] : [];
  } catch (e) {
    return [];
  }
}

export function saveFavorites(favIds) {
  localStorage.setItem(FAV_KEY, JSON.stringify(favIds));
  renderFavoritesBadge(favIds);
}

export function isFavorite(state, productId) {
  return (state.favorites || []).includes(productId);
}

export function pruneFavorites(state) {
  const validIds = new Set((state.products || []).map((p) => p.id));
  const clean = (state.favorites || []).filter((id) => validIds.has(id));
  if (clean.length !== (state.favorites || []).length) {
    state.favorites = clean;
    saveFavorites(clean);
  }
}

export function renderFavoritesBadge(favIds) {
  const badge = $("#fav-count");
  if (!badge) return;
  const total = (favIds || []).length;
  badge.textContent = String(total);
  badge.classList.toggle("hidden", total === 0);
}

export function toggleFavorite(state, productId, productName = "") {
  const idx = state.favorites.indexOf(productId);
  let added = false;
  if (idx >= 0) {
    state.favorites.splice(idx, 1);
    toast(productName ? `Quitado de favoritos: ${productName}` : "Quitado de favoritos");
  } else {
    state.favorites.push(productId);
    added = true;
    toast(productName ? `Guardado en favoritos: ${productName}` : "Guardado en favoritos");
  }
  saveFavorites(state.favorites);
  return added;
}

export function closeFavoritesModal() {
  const root = $("#modal-root");
  if (root) root.innerHTML = "";
  document.body.classList.remove("modal-open");
}

export function openFavoritesModal(state, { onOpenProduct, onUpdate } = {}) {
  const preciosOn = !(state.config && state.config.mostrarPrecios === false);
  const favProducts = (state.favorites || [])
    .map((id) => state.products.find((p) => p.id === id))
    .filter(Boolean);

  const itemsHtml = favProducts.map((p) => {
    const thumb = (p.imagenes && p.imagenes[0]) || "";
    const avail = availableTalles(p);
    const hasStock = totalStock(p) > 0;
    return `
      <div class="cart-item-row">
        <div class="cart-item-thumb">
          ${thumb ? `<img src="${escAttr(thumb)}" alt="">` : "<span>Sin foto</span>"}
        </div>
        <div class="cart-item-info">
          <div class="cart-item-name">${escHtml(p.nombre)}</div>
          <div class="cart-item-meta">
            ${hasStock ? `Talles: <strong>${escHtml(avail.join(" · "))}</strong>` : `<span style="color:#8A2A22;">Sin stock actual</span>`}
            ${preciosOn ? " · " + escHtml(priceRange(p, true)) : ""}
          </div>
        </div>
        <button class="btn btn-outline btn-sm" data-fav-open="${escAttr(p.id)}" type="button" style="padding:6px 10px;font-size:.78rem;">Ver</button>
        <button class="cart-rm-btn" data-fav-rm="${escAttr(p.id)}" type="button" aria-label="Quitar de favoritos">✕</button>
      </div>`;
  }).join("");

  const c = state.config || {};
  const talleFiltro = state.filters && state.filters.talle ? ` (busco talle ${state.filters.talle})` : "";
  const waLines = favProducts.map((p) => {
    const url = `${location.origin}${location.pathname}?p=${encodeURIComponent(p.id)}`;
    return `• ${p.nombre}${preciosOn ? " — " + priceRange(p, true) : ""} (${url})`;
  }).join("\n");
  const waText = `¡Hola! Guardé estos favoritos en la web${talleFiltro} y quería consultar:\n${waLines}`;
  const waHref = waLink(c.whatsapp, waText);

  document.body.classList.add("modal-open");
  $("#modal-root").innerHTML = `
  <div class="modal-overlay" id="fav-overlay">
    <div class="modal modal--narrow">
      <button class="modal-close" id="fav-close" type="button" aria-label="Cerrar favoritos">✕</button>
      <div class="modal-body" style="padding:26px;">
        <h2 style="margin-bottom:4px;">Tus favoritos ${favProducts.length ? `(${favProducts.length})` : ""}</h2>
        <p style="font-size:.86rem;color:var(--color-gray-600);margin:0 0 14px;">
          Guardá los modelos que te gustaron para compararlos o consultarlos todos juntos por WhatsApp.
        </p>
        <div class="cart-list">
          ${favProducts.length ? itemsHtml : `<div class="cart-empty">Todavía no guardaste favoritos. Tocá el corazón ♡ en cualquier modelo para guardarlo acá.</div>`}
        </div>
        ${favProducts.length ? `
          <a class="btn btn-primary btn-block" style="margin-top:16px;" href="${escAttr(waHref)}" target="_blank" rel="noopener">💬 Consultar mis favoritos por WhatsApp</a>
          <button class="btn btn-outline btn-block btn-sm" style="margin-top:8px;" id="fav-clear-all" type="button">Vaciar favoritos</button>
        ` : ""}
      </div>
    </div>
  </div>`;

  $("#fav-overlay").addEventListener("click", (e) => {
    if (e.target.id === "fav-overlay") closeFavoritesModal();
  });
  $("#fav-close").addEventListener("click", closeFavoritesModal);

  $$("[data-fav-open]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-fav-open");
      closeFavoritesModal();
      if (typeof onOpenProduct === "function") onOpenProduct(id, (state.filters && state.filters.talle) || "");
    })
  );

  $$("[data-fav-rm]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-fav-rm");
      const p = state.products.find((x) => x.id === id);
      toggleFavorite(state, id, p ? p.nombre : "");
      if (typeof onUpdate === "function") onUpdate();
      openFavoritesModal(state, { onOpenProduct, onUpdate });
    })
  );

  const clearBtn = $("#fav-clear-all");
  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      state.favorites = [];
      saveFavorites([]);
      if (typeof onUpdate === "function") onUpdate();
      openFavoritesModal(state, { onOpenProduct, onUpdate });
    });
  }
}
