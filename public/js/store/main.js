import { escHtml, waLink } from "../shared/format.js";
import { $, $$ } from "../shared/ui.js";
import { apiGet } from "../shared/api.js";
import { storeState } from "./state.js";
import {
  buildFilterOptions,
  hydrateFiltersFromUrl,
  syncUrlFromFilters,
  syncInputsFromState,
  computeFilteredProducts,
  renderSizeBar,
  renderCategoryTabs,
  renderColorSwatches,
  renderActiveChips,
  renderResultsHeader,
  initSmartStickyBar,
  initFilterEvents
} from "./filters.js";
import { renderCatalog } from "./catalog.js";
import { renderCartBadge, openCartModal, closeCartModal } from "./cart.js";
import {
  pruneFavorites,
  renderFavoritesBadge,
  openFavoritesModal,
  closeFavoritesModal
} from "./favorites.js";
import {
  openProductModal,
  closeProductModal,
  closeLightbox,
  setModalFavoriteCallback
} from "./product-modal.js";

function applyBranding() {
  const c = storeState.config || {};
  document.title = `${c.nombreTienda || "UniformAR"} · Ambos y uniformes de salud`;

  const heroTitle = $("#hero-title");
  if (heroTitle) heroTitle.textContent = c.heroTagline || c.heroTitulo || "Ambos y uniformes de salud";

  const heroDesc = $("#hero-desc");
  if (heroDesc) {
    heroDesc.textContent = c.descripcion || "";
    heroDesc.classList.toggle("hidden", !c.descripcion);
  }

  $("#foot-desc").textContent = c.descripcion || "";
  $("#foot-wa").textContent = "WhatsApp: " + (c.whatsapp ? "+" + c.whatsapp : "—");
  $("#foot-loc").textContent = c.ubicacion || "";
  $("#foot-envios").textContent = c.mensajeEnvios || "";

  const ann = $("#announcement-bar-text");
  if (ann) {
    const parts = [c.ubicacion, c.mensajeEnvios].filter(Boolean);
    ann.textContent = parts.length ? parts.join(" · ") : "Stock real actualizado por talle · Consultá por WhatsApp";
  }

  const ig = c.instagram ? `https://www.instagram.com/${c.instagram.replace("@", "")}/` : "#";
  const wa = waLink(c.whatsapp, `Hola! Vengo de la web de ${c.nombreTienda || "UniformAR"} 🙂`);
  ["#ig-link", "#ig-link-2"].forEach((s) => { const el = $(s); if (el) el.href = ig; });
  ["#wa-link", "#wa-link-2", "#wa-float"].forEach((s) => { const el = $(s); if (el) el.href = wa; });

  if (c.colorPrimario) {
    document.documentElement.style.setProperty("--navy", c.colorPrimario);
    document.documentElement.style.setProperty("--color-primary", c.colorPrimario);
  }
  if (c.colorAcento) {
    document.documentElement.style.setProperty("--azul", c.colorAcento);
    document.documentElement.style.setProperty("--color-accent", c.colorAcento);
  }
  if (c.logoDataUrl) {
    $$(".brand-logo-img").forEach((img) => { img.src = c.logoDataUrl; });
  }
  if (c.faviconDataUrl) {
    const link = $('link[rel="icon"]');
    if (link) link.href = c.faviconDataUrl;
  }

  const heroSection = $("#hero-section");
  if (heroSection) {
    if (c.bannerDataUrl) {
      heroSection.classList.add("has-banner");
      heroSection.style.backgroundImage = `linear-gradient(180deg, rgba(5,57,108,.68), rgba(5,57,108,.86)), url("${c.bannerDataUrl}")`;
      heroSection.style.backgroundSize = "cover";
      heroSection.style.backgroundPosition = "center";
    } else {
      heroSection.classList.remove("has-banner");
      heroSection.style.backgroundImage = "";
    }
  }

  const horariosEl = $("#foot-horarios");
  if (horariosEl) {
    horariosEl.textContent = c.horarios ? "Horarios: " + c.horarios : "";
    horariosEl.classList.toggle("hidden", !c.horarios);
  }
  const pagosEl = $("#foot-pagos");
  if (pagosEl) {
    pagosEl.textContent = c.metodosPago ? "Medios de pago: " + c.metodosPago : "";
    pagosEl.classList.toggle("hidden", !c.metodosPago);
  }
  $$('option[value^="precio"]', $("#f-orden")).forEach((o) => {
    o.hidden = c.mostrarPrecios === false;
  });
}

function updateStoreView(updateUrl = true) {
  syncInputsFromState();
  if (updateUrl) syncUrlFromFilters();
  computeFilteredProducts();
  renderSizeBar(updateStoreView);
  renderCategoryTabs(updateStoreView);
  renderColorSwatches(updateStoreView);
  renderActiveChips(updateStoreView);
  renderResultsHeader();
  renderCatalog({
    onOpenProduct: (id, activeTalle) => openProductModal(storeState, id, activeTalle),
    onResetFilters: () => {
      buildFilterOptions(updateStoreView);
      updateStoreView(true);
    },
    onEnableOutOfStock: () => {
      buildFilterOptions(updateStoreView);
      updateStoreView(true);
    },
    onFavoriteChange: () => updateStoreView(false)
  });
}

async function loadData() {
  try {
    const data = await apiGet("/api/data");
    storeState.config = data.config || {};
    storeState.products = (data.products || []).filter((p) => p.activo !== false);
    storeState.categorias = data.categorias || [];

    pruneFavorites(storeState);
    applyBranding();
    const { hasFilterParams, productId } = hydrateFiltersFromUrl();
    updateStoreView(false);
    renderCartBadge(storeState.cart);
    renderFavoritesBadge(storeState.favorites);

    if (productId) {
      openProductModal(storeState, productId, storeState.filters.talle);
    } else if (hasFilterParams) {
      const catEl = $("#catalogo");
      if (catEl) catEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  } catch (err) {
    $("#grid-container").innerHTML = `<div class="empty-state"><h3>No se pudo cargar el catálogo</h3><p>Volvé a intentar en unos minutos. (${escHtml(err.message)})</p></div>`;
  }
}

function initGlobalEvents() {
  initFilterEvents(updateStoreView);
  initSmartStickyBar();
  setModalFavoriteCallback(() => updateStoreView(false));

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (storeState.lightboxOpen) {
        closeLightbox(storeState);
      } else if (storeState.selected) {
        closeProductModal(storeState);
      } else {
        closeCartModal();
        closeFavoritesModal();
      }
    }
  });

  const menuToggle = $("#menu-toggle");
  const mainNav = $("#main-nav");
  if (menuToggle && mainNav) {
    menuToggle.addEventListener("click", () => {
      const open = mainNav.classList.toggle("open");
      menuToggle.classList.toggle("open", open);
      menuToggle.setAttribute("aria-expanded", String(open));
    });
    $$("a", mainNav).forEach((a) =>
      a.addEventListener("click", () => {
        mainNav.classList.remove("open");
        menuToggle.classList.remove("open");
        menuToggle.setAttribute("aria-expanded", "false");
      })
    );
  }

  const cartBtn = $("#cart-btn");
  if (cartBtn) cartBtn.addEventListener("click", () => openCartModal(storeState));

  const favBtn = $("#fav-btn");
  if (favBtn) {
    favBtn.addEventListener("click", () =>
      openFavoritesModal(storeState, {
        onOpenProduct: (id, talle) => openProductModal(storeState, id, talle),
        onUpdate: () => updateStoreView(false)
      })
    );
  }

  $("#year").textContent = new Date().getFullYear();
}

initGlobalEvents();
loadData();
