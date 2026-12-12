import { escHtml, escAttr, norm, stripHtml, waLink, sortTalles } from "../shared/format.js";
import { $, $$ } from "../shared/ui.js";
import { apiGet } from "../shared/api.js";
import { totalStock, availableTalles, hasStockForFilter, minPrice, priceRange, hasOffer } from "../shared/stock.js";
import { loadCart, renderCartBadge, openCartModal, closeCartModal } from "./cart.js";
import { openProductModal, closeProductModal } from "./product-modal.js";

const state = {
  config: null,
  products: [],
  categorias: [],
  filtered: [],
  selected: null,
  selTalle: null,
  cart: loadCart()
};

function applyBranding() {
  const c = state.config || {};
  document.title = `${c.nombreTienda || "UniformAR"} · Ambos y uniformes de salud`;
  $("#hero-title").textContent = c.heroTitulo || "UNIFORMAR";
  $("#hero-tag").textContent = c.heroTagline || "";
  $("#hero-tag").style.display = c.heroTagline ? "" : "none";
  $("#hero-desc").textContent = c.descripcion || "";
  $("#foot-desc").textContent = c.descripcion || "";
  $("#foot-wa").textContent = "WhatsApp: " + (c.whatsapp ? "+" + c.whatsapp : "—");
  $("#foot-loc").textContent = c.ubicacion || "";
  $("#foot-envios").textContent = c.mensajeEnvios || "";

  const ig = c.instagram ? `https://www.instagram.com/${c.instagram.replace("@", "")}/` : "#";
  const wa = waLink(c.whatsapp, `Hola! Vengo de la web de ${c.nombreTienda || "UniformAR"} 🙂`);
  ["#ig-link", "#ig-link-2"].forEach((s) => { const el = $(s); if (el) el.href = ig; });
  ["#wa-link", "#wa-link-2", "#wa-link-hero", "#wa-float"].forEach((s) => { const el = $(s); if (el) el.href = wa; });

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
      heroSection.style.backgroundImage = `linear-gradient(180deg, rgba(5,57,108,.55), rgba(5,57,108,.75)), url("${c.bannerDataUrl}")`;
      heroSection.style.backgroundSize = "cover";
      heroSection.style.backgroundPosition = "center";
    } else {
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

function fillSelect(sel, values, placeholder) {
  sel.innerHTML = `<option value="">${escHtml(placeholder)}</option>` +
    values.map((v) => `<option value="${escAttr(v)}">${escHtml(v)}</option>`).join("");
}

function buildFilterOptions() {
  const talles = new Set();
  const colores = new Set();
  const productosConStock = state.products.filter((p) => totalStock(p) > 0);

  productosConStock.forEach((p) => {
    availableTalles(p).forEach((t) => talles.add(t));
    const colorLabel = p.colorGrupo || p.color;
    if (colorLabel) colores.add(colorLabel);
  });

  let cats;
  const activasConfiguradas = (state.categorias || []).filter((c) => c.activo !== false && c.nombre);
  if (activasConfiguradas.length) {
    const nombresConProductos = new Set(productosConStock.map((p) => p.categoria).filter(Boolean));
    cats = activasConfiguradas.map((c) => c.nombre).filter((n) => nombresConProductos.has(n));
  } else {
    cats = [...new Set(productosConStock.map((p) => p.categoria).filter(Boolean))].sort();
  }

  fillSelect($("#f-categoria"), cats, "Todas las categorías");
  fillSelect($("#f-talle"), sortTalles([...talles]), "Todos los talles");
  fillSelect($("#f-color"), [...colores].sort((a, b) => a.localeCompare(b, "es")), "Todos los colores");
}

function setSelectCaseInsensitive(sel, rawValue) {
  if (!rawValue) return;
  const target = norm(rawValue);
  const opt = [...sel.options].find((o) => norm(o.value) === target);
  if (opt) sel.value = opt.value;
}

function hydrateFiltersFromUrl() {
  const params = new URLSearchParams(location.search);
  const q = params.get("q");
  const cat = params.get("cat") || params.get("categoria");
  const talle = params.get("talle");
  const color = params.get("color");
  if (q) $("#f-search").value = q;
  if (cat) setSelectCaseInsensitive($("#f-categoria"), cat);
  if (talle) setSelectCaseInsensitive($("#f-talle"), talle);
  if (color) setSelectCaseInsensitive($("#f-color"), color);
  return {
    hasFilterParams: !!(q || cat || talle || color),
    productId: params.get("p") || ""
  };
}

function syncUrlFromFilters() {
  const url = new URL(location.href);
  const setOrDel = (key, val) => {
    if (val) url.searchParams.set(key, val);
    else url.searchParams.delete(key);
  };
  setOrDel("q", $("#f-search").value.trim());
  setOrDel("cat", $("#f-categoria").value);
  setOrDel("talle", $("#f-talle").value);
  setOrDel("color", $("#f-color").value);
  history.replaceState(null, "", url.pathname + (url.search || "") + url.hash);
}

function applyFilters(updateUrl = true) {
  const q = norm($("#f-search").value.trim());
  const cat = $("#f-categoria").value;
  const talle = $("#f-talle").value;
  const color = $("#f-color").value;
  const orden = $("#f-orden").value;

  state.filtered = state.products.filter((p) => {
    if (totalStock(p) <= 0) return false;
    if (q) {
      const hay = norm(`${p.nombre} ${p.modeloBase || ""} ${p.color || ""} ${p.colorGrupo || ""} ${p.tela || ""} ${p.categoria || ""} ${stripHtml(p.descripcion || "")}`);
      if (!q.split(/\s+/).every((word) => hay.includes(word))) return false;
    }
    if (cat && p.categoria !== cat) return false;
    if ((talle || color) && !hasStockForFilter(p, { talle, color })) return false;
    return true;
  });

  if (orden === "nombre") state.filtered.sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es"));
  else if (orden === "precio-asc") state.filtered.sort((a, b) => minPrice(a) - minPrice(b));
  else if (orden === "precio-desc") state.filtered.sort((a, b) => minPrice(b) - minPrice(a));

  const anyFilter = q || cat || talle || color || (orden && orden !== "orden");
  const clearBtn = $("#f-clear");
  clearBtn.hidden = !anyFilter;
  clearBtn.style.display = anyFilter ? "inline" : "none";

  if (updateUrl) syncUrlFromFilters();
  renderGrid();
}

function cardHtml(p) {
  const img = (p.imagenes || [])[0];
  const preciosOn = !(state.config && state.config.mostrarPrecios === false);
  const avail = availableTalles(p);
  const badge = hasOffer(p)
    ? '<span class="badge" style="background:#D64545;">Oferta</span>'
    : (p.destacado ? '<span class="badge">Destacado</span>' : "");
  const tallesTxt = avail.length ? avail.join(" · ") : "";

  return `
  <div class="card" data-open="${escAttr(p.id)}">
    <div class="thumb">
      ${badge}
      ${img ? `<img src="${escAttr(img)}" alt="${escAttr(p.nombre)}" loading="lazy">` : '<span class="noimg">Sin foto todavía</span>'}
    </div>
    <div class="info">
      <span class="cat">${escHtml(p.categoria || "")}${p.tela ? " · " + escHtml(p.tela) : ""}</span>
      <h3>${escHtml(p.nombre)}</h3>
      <div class="swatches" style="align-items:center;">
        ${p.color ? `<span class="swatch-dot" style="background:${escAttr(p.colorHex || "#05396C")}" title="${escAttr(p.color)}"></span>` : ""}
        <span style="font-size:.76rem;color:var(--muted);font-weight:600;">Talles: ${escHtml(tallesTxt)}</span>
      </div>
      <span class="price">${escHtml(priceRange(p, preciosOn))}</span>
    </div>
  </div>`;
}

function renderGrid() {
  const el = $("#grid-container");
  if (!state.products.length) {
    el.innerHTML = `<div class="empty-state"><h3>Estamos preparando el catálogo</h3><p>Muy pronto vas a poder ver todos los modelos acá. ¡Volvé pronto!</p></div>`;
    return;
  }
  if (!state.filtered.length) {
    el.innerHTML = `<div class="empty-state"><h3>No encontramos productos disponibles</h3><p>Probá con otro talle, búsqueda o filtro.</p></div>`;
    return;
  }
  el.innerHTML = `<div class="grid">${state.filtered.map(cardHtml).join("")}</div>`;
  const activeTalle = $("#f-talle").value;
  $$("[data-open]", el).forEach((card) => {
    card.addEventListener("click", () => openProductModal(state, card.getAttribute("data-open"), activeTalle));
  });
}

async function loadData() {
  try {
    const data = await apiGet("/api/data");
    state.config = data.config || {};
    state.products = (data.products || []).filter((p) => p.activo !== false);
    state.categorias = data.categorias || [];
    applyBranding();
    buildFilterOptions();
    const { hasFilterParams, productId } = hydrateFiltersFromUrl();
    applyFilters(false);
    renderCartBadge(state.cart);

    if (productId) {
      openProductModal(state, productId, $("#f-talle").value);
    } else if (hasFilterParams) {
      const catEl = $("#catalogo");
      if (catEl) catEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  } catch (err) {
    $("#grid-container").innerHTML = `<div class="empty-state"><h3>No se pudo cargar el catálogo</h3><p>Volvé a intentar en unos minutos. (${escHtml(err.message)})</p></div>`;
  }
}

function initEvents() {
  ["#f-search", "#f-categoria", "#f-talle", "#f-color", "#f-orden"].forEach((sel) => {
    document.addEventListener("input", (e) => { if (e.target.matches(sel)) applyFilters(true); });
    document.addEventListener("change", (e) => { if (e.target.matches(sel)) applyFilters(true); });
  });

  $("#f-clear").addEventListener("click", () => {
    $("#f-search").value = "";
    $("#f-categoria").value = "";
    $("#f-talle").value = "";
    $("#f-color").value = "";
    $("#f-orden").value = "orden";
    applyFilters(true);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeProductModal(state);
      closeCartModal();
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
    $$("a", mainNav).forEach((a) => a.addEventListener("click", () => {
      mainNav.classList.remove("open");
      menuToggle.classList.remove("open");
      menuToggle.setAttribute("aria-expanded", "false");
    }));
  }

  const filtersToggle = $("#filters-toggle");
  const filtersPanel = $("#filters");
  if (filtersToggle && filtersPanel) {
    filtersToggle.addEventListener("click", () => {
      const open = filtersPanel.classList.toggle("open");
      filtersToggle.setAttribute("aria-expanded", String(open));
    });
  }

  const cartBtn = $("#cart-btn");
  if (cartBtn) cartBtn.addEventListener("click", () => openCartModal(state));

  $("#year").textContent = new Date().getFullYear();
}

initEvents();
loadData();
