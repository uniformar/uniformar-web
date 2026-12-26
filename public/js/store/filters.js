import { escHtml, escAttr, norm, stripHtml, sortTalles, canonicalTalle } from "../shared/format.js";
import { $, $$, toast } from "../shared/ui.js";
import {
  totalStock,
  availableTalles,
  allTalles,
  matchesMetaFilters,
  hasStockForFilter,
  hasTalleDefined,
  minPrice,
  hasOffer
} from "../shared/stock.js";
import { storeState, resetFiltersState } from "./state.js";

const COLOR_SWATCH_HEX = {
  negro: "#1C1F24",
  blanco: "#FFFFFF",
  azul: "#05396C",
  celeste: "#6EC1E4",
  turquesa: "#1FA6A0",
  verde: "#2E7D5B",
  rosa: "#E57AA8",
  violeta: "#7B5EA7",
  bordo: "#7A1F2B",
  rojo: "#C0392B",
  gris: "#8B95A1",
  beige: "#C8B398",
  amarillo: "#E3B83B",
  naranja: "#E07A38",
  estampado: "conic-gradient(#05396C, #E57AA8, #2E7D5B, #E3B83B, #05396C)",
  otro: "#94A3B8"
};

function getColorSwatchBg(label, fallbackHex) {
  const key = norm(label);
  if (COLOR_SWATCH_HEX[key]) return COLOR_SWATCH_HEX[key];
  return fallbackHex || "#94A3B8";
}

function matchesSearch(p, q) {
  if (!q) return true;
  const hay = norm(
    `${p.nombre} ${p.modeloBase || ""} ${p.color || ""} ${p.colorGrupo || ""} ${p.tela || ""} ${p.categoria || ""} ${p.sku || ""} ${stripHtml(p.descripcion || "")}`
  );
  return q.split(/\s+/).every((word) => hay.includes(word));
}

function getBasePoolForSizes() {
  const f = storeState.filters;
  const q = norm(f.q.trim());
  return storeState.products.filter((p) => {
    if (!f.incluirAgotados && totalStock(p) <= 0) return false;
    if (f.soloFavoritos && !storeState.favorites.includes(p.id)) return false;
    if (!matchesSearch(p, q)) return false;
    if (!matchesMetaFilters(p, { cat: f.cat, color: f.color, tela: f.tela })) return false;
    if (f.soloOfertas && !hasOffer(p)) return false;
    return true;
  });
}

function fillSelect(sel, values, placeholder, selectedValue = "") {
  if (!sel) return;
  sel.innerHTML =
    `<option value="">${escHtml(placeholder)}</option>` +
    values
      .map((v) => `<option value="${escAttr(v)}" ${v === selectedValue ? "selected" : ""}>${escHtml(v)}</option>`)
      .join("");
}

function getAvailableCategories(pool) {
  const activasConfiguradas = (storeState.categorias || []).filter((c) => c.activo !== false && c.nombre);
  if (activasConfiguradas.length) {
    const nombresConProductos = new Set(pool.map((p) => p.categoria).filter(Boolean));
    return activasConfiguradas.map((c) => c.nombre).filter((n) => nombresConProductos.has(n));
  }
  const counts = new Map();
  pool.forEach((p) => {
    if (!p.categoria) return;
    counts.set(p.categoria, (counts.get(p.categoria) || 0) + 1);
  });
  return [...counts.keys()].sort((a, b) => (counts.get(b) - counts.get(a)) || a.localeCompare(b, "es"));
}

function getAvailableColors(pool) {
  const map = new Map();
  pool.forEach((p) => {
    const label = p.colorGrupo || p.color;
    if (!label) return;
    if (!map.has(label)) {
      map.set(label, { label, hex: getColorSwatchBg(label, p.colorHex), count: 0 });
    }
    map.get(label).count += 1;
  });
  return [...map.values()].sort((a, b) => a.label.localeCompare(b.label, "es"));
}

export function buildFilterOptions(onChange) {
  const f = storeState.filters;
  const pool = storeState.products.filter((p) => f.incluirAgotados || totalStock(p) > 0);

  const telas = new Set();
  let anyOffers = false;

  pool.forEach((p) => {
    if (p.tela) telas.add(p.tela);
    if (hasOffer(p)) anyOffers = true;
  });

  const cats = getAvailableCategories(pool);
  fillSelect($("#f-categoria"), cats, "Todas las categorías", f.cat);

  const telaSel = $("#f-tela");
  if (telaSel) {
    const telasArr = [...telas].sort((a, b) => a.localeCompare(b, "es"));
    fillSelect(telaSel, telasArr, "Todas las telas", f.tela);
    telaSel.classList.toggle("hidden", telasArr.length === 0);
  }

  const offerChip = $("#f-ofertas-btn");
  if (offerChip) {
    offerChip.classList.toggle("hidden", !anyOffers);
    offerChip.classList.toggle("active", !!f.soloOfertas);
  }

  if (typeof onChange === "function") {
    renderCategoryTabs(onChange);
    renderColorSwatches(onChange);
  }
}

export function renderCategoryTabs(onChange) {
  const cont = $("#cat-tabs-row");
  if (!cont) return;

  const f = storeState.filters;
  const pool = storeState.products.filter((p) => f.incluirAgotados || totalStock(p) > 0);
  const cats = getAvailableCategories(pool);

  if (cats.length <= 1) {
    cont.classList.add("hidden");
    cont.innerHTML = "";
    return;
  }

  cont.classList.remove("hidden");
  cont.innerHTML = `
    <button class="cat-tab ${!f.cat ? "active" : ""}" data-cat-tab="" type="button">Todas</button>
    ${cats.map((c) => `
      <button class="cat-tab ${f.cat === c ? "active" : ""}" data-cat-tab="${escAttr(c)}" type="button">${escHtml(c)}</button>`).join("")}`;

  $$("[data-cat-tab]", cont).forEach((btn) =>
    btn.addEventListener("click", () => {
      const val = btn.getAttribute("data-cat-tab");
      storeState.filters.cat = storeState.filters.cat === val ? "" : val;
      onChange(true);
    })
  );
}

export function renderColorSwatches(onChange) {
  const wrap = $("#color-swatches-filter");
  if (!wrap) return;

  const f = storeState.filters;
  const pool = storeState.products.filter((p) => f.incluirAgotados || totalStock(p) > 0);
  const colors = getAvailableColors(pool);

  if (!colors.length) {
    wrap.classList.add("hidden");
    wrap.innerHTML = "";
    return;
  }

  wrap.classList.remove("hidden");
  wrap.innerHTML = `
    <span class="color-filter-label">Color:</span>
    <div class="color-filter-pills">
      <button type="button" class="color-pill ${!f.color ? "active" : ""}" data-color-pill="">Todos</button>
      ${colors.map((c) => `
        <button type="button" class="color-pill ${norm(f.color) === norm(c.label) ? "active" : ""}" data-color-pill="${escAttr(c.label)}">
          <span class="color-pill-dot" style="background:${escAttr(c.hex)}"></span>
          <span>${escHtml(c.label)}</span>
        </button>`).join("")}
    </div>`;

  $$("[data-color-pill]", wrap).forEach((btn) =>
    btn.addEventListener("click", () => {
      const val = btn.getAttribute("data-color-pill");
      storeState.filters.color = norm(storeState.filters.color) === norm(val) ? "" : val;
      onChange(true);
    })
  );
}

export function renderSizeBar(onChange) {
  const bar = $("#size-bar-pills");
  if (!bar) return;

  const f = storeState.filters;
  const basePool = getBasePoolForSizes();

  const allCatalogSizes = new Set();
  storeState.products.forEach((p) => {
    const szs = f.incluirAgotados ? allTalles(p) : availableTalles(p);
    szs.forEach((t) => allCatalogSizes.add(canonicalTalle(t)));
  });

  const countBySize = new Map();
  basePool.forEach((p) => {
    const szs = f.incluirAgotados ? allTalles(p) : availableTalles(p);
    szs.forEach((t) => {
      const key = canonicalTalle(t).toUpperCase();
      countBySize.set(key, (countBySize.get(key) || 0) + 1);
    });
  });

  const ordered = sortTalles([...allCatalogSizes]);

  bar.innerHTML = `
    <button class="size-pill ${!f.talle ? "active" : ""}" data-size-pill="" type="button">
      <span>Todos</span>
      <span class="sp-cnt">${basePool.length}</span>
    </button>
    ${ordered.map((t) => {
      const key = canonicalTalle(t).toUpperCase();
      const cnt = countBySize.get(key) || 0;
      const isSelected = f.talle && canonicalTalle(f.talle).toUpperCase() === key;
      const isEmpty = cnt === 0 && !isSelected;
      return `
        <button class="size-pill ${isSelected ? "active" : ""} ${isEmpty ? "is-empty" : ""}" data-size-pill="${escAttr(t)}" type="button">
          <span>${escHtml(t)}</span>
          <span class="sp-cnt">${cnt}</span>
        </button>`;
    }).join("")}`;

  $$("[data-size-pill]", bar).forEach((btn) =>
    btn.addEventListener("click", () => {
      const val = canonicalTalle(btn.getAttribute("data-size-pill"));
      storeState.filters.talle = storeState.filters.talle === val ? "" : val;
      onChange(true);
    })
  );
}

export function renderActiveChips(onChange) {
  const wrap = $("#active-filters");
  if (!wrap) return;

  const f = storeState.filters;
  const chips = [];
  if (f.talle) chips.push({ key: "talle", label: `Talle: ${f.talle}` });
  if (f.cat) chips.push({ key: "cat", label: `Categoría: ${f.cat}` });
  if (f.color) chips.push({ key: "color", label: `Color: ${f.color}` });
  if (f.tela) chips.push({ key: "tela", label: `Tela: ${f.tela}` });
  if (f.q.trim()) chips.push({ key: "q", label: `Búsqueda: "${f.q.trim()}"` });
  if (f.soloOfertas) chips.push({ key: "soloOfertas", label: "Solo ofertas" });
  if (f.soloFavoritos) chips.push({ key: "soloFavoritos", label: "Mis favoritos" });
  if (f.incluirAgotados) chips.push({ key: "incluirAgotados", label: "Incluye sin stock" });

  if (!chips.length) {
    wrap.classList.add("hidden");
    wrap.innerHTML = "";
    return;
  }

  wrap.classList.remove("hidden");
  wrap.innerHTML =
    chips
      .map(
        (c) => `
      <button class="active-chip" data-rm-filter="${escAttr(c.key)}" type="button">
        <span>${escHtml(c.label)}</span>
        <span aria-hidden="true">✕</span>
      </button>`
      )
      .join("") +
    `<button class="active-chip-clear" id="chips-clear-all" type="button">Limpiar todo</button>`;

  $$("[data-rm-filter]", wrap).forEach((btn) =>
    btn.addEventListener("click", () => {
      const k = btn.getAttribute("data-rm-filter");
      if (k === "soloOfertas" || k === "soloFavoritos" || k === "incluirAgotados") storeState.filters[k] = false;
      else storeState.filters[k] = "";
      syncInputsFromState();
      if (k === "incluirAgotados") buildFilterOptions(onChange);
      onChange(true);
    })
  );

  const clearAll = $("#chips-clear-all", wrap);
  if (clearAll) {
    clearAll.addEventListener("click", () => {
      resetFiltersState();
      syncInputsFromState();
      buildFilterOptions(onChange);
      onChange(true);
    });
  }
}

export function syncInputsFromState() {
  const f = storeState.filters;
  const setVal = (sel, v) => { const el = $(sel); if (el) el.value = v; };
  setVal("#f-search", f.q);
  setVal("#f-categoria", f.cat);
  setVal("#f-tela", f.tela);
  setVal("#f-orden", f.orden);

  const clearSearch = $("#f-search-clear");
  if (clearSearch) clearSearch.classList.toggle("hidden", !f.q);

  const offerBtn = $("#f-ofertas-btn");
  if (offerBtn) offerBtn.classList.toggle("active", !!f.soloOfertas);

  const favChip = $("#f-favoritos-btn");
  if (favChip) {
    const favCount = (storeState.favorites || []).length;
    if (favCount === 0 && f.soloFavoritos) f.soloFavoritos = false;
    favChip.classList.toggle("hidden", favCount === 0);
    favChip.classList.toggle("active", !!f.soloFavoritos);
    favChip.textContent = `♥ Favoritos (${favCount})`;
  }

  const oosToggle = $("#f-agotados");
  if (oosToggle) oosToggle.checked = !!f.incluirAgotados;

  const secondaryCount = [
    f.color,
    f.tela,
    f.orden !== "orden" ? f.orden : "",
    f.soloOfertas ? "1" : "",
    f.soloFavoritos ? "1" : "",
    f.incluirAgotados ? "1" : ""
  ].filter(Boolean).length;

  const badge = $("#filters-active-count");
  if (badge) {
    badge.textContent = secondaryCount ? String(secondaryCount) : "";
    badge.classList.toggle("hidden", secondaryCount === 0);
  }
}

function findMatchingOption(values, raw) {
  if (!raw) return "";
  const target = norm(raw);
  return values.find((v) => norm(v) === target) || "";
}

export function hydrateFiltersFromUrl() {
  const params = new URLSearchParams(location.search);
  const f = storeState.filters;

  f.q = params.get("q") || "";
  f.soloOfertas = params.get("ofertas") === "1";
  f.incluirAgotados = params.get("agotados") === "1";

  const ordenParam = params.get("orden");
  if (["orden", "nuevos", "precio-asc", "precio-desc", "nombre"].includes(ordenParam)) {
    f.orden = ordenParam;
  }

  buildFilterOptions();

  const rawTalle = params.get("talle");
  if (rawTalle) {
    const canon = canonicalTalle(rawTalle);
    const allSz = new Set();
    storeState.products.forEach((p) => allTalles(p).forEach((t) => allSz.add(t)));
    f.talle = findMatchingOption([...allSz], canon) || canon;
  }

  const rawCat = params.get("cat") || params.get("categoria");
  if (rawCat) {
    const pool = storeState.products.filter((p) => f.incluirAgotados || totalStock(p) > 0);
    f.cat = findMatchingOption(getAvailableCategories(pool), rawCat);
  }

  const rawColor = params.get("color");
  if (rawColor) {
    const pool = storeState.products.filter((p) => f.incluirAgotados || totalStock(p) > 0);
    const colors = getAvailableColors(pool).map((c) => c.label);
    f.color = findMatchingOption(colors, rawColor);
  }

  const rawTela = params.get("tela");
  if (rawTela && $("#f-tela")) {
    const opts = [...$("#f-tela").options].map((o) => o.value).filter(Boolean);
    f.tela = findMatchingOption(opts, rawTela);
  }

  syncInputsFromState();

  return {
    hasFilterParams: !!(f.q || f.talle || f.cat || f.color || f.tela || f.soloOfertas),
    productId: params.get("p") || ""
  };
}

export function syncUrlFromFilters() {
  const f = storeState.filters;
  const url = new URL(location.href);
  const setOrDel = (key, val) => {
    if (val) url.searchParams.set(key, val);
    else url.searchParams.delete(key);
  };
  setOrDel("talle", f.talle ? canonicalTalle(f.talle) : "");
  setOrDel("cat", f.cat);
  setOrDel("color", f.color);
  setOrDel("tela", f.tela);
  setOrDel("q", f.q.trim());
  setOrDel("orden", f.orden !== "orden" ? f.orden : "");
  setOrDel("ofertas", f.soloOfertas ? "1" : "");
  setOrDel("agotados", f.incluirAgotados ? "1" : "");
  history.replaceState(null, "", url.pathname + (url.search || "") + url.hash);
}

export function computeFilteredProducts() {
  const f = storeState.filters;
  const q = norm(f.q.trim());

  const list = storeState.products.filter((p) => {
    if (f.soloFavoritos && !storeState.favorites.includes(p.id)) return false;
    if (!matchesSearch(p, q)) return false;
    if (!matchesMetaFilters(p, { cat: f.cat, color: f.color, tela: f.tela })) return false;
    if (f.soloOfertas && !hasOffer(p, f.talle)) return false;

    if (f.incluirAgotados) {
      if (f.talle && !hasTalleDefined(p, f.talle)) return false;
      return true;
    }

    if (totalStock(p) <= 0) return false;
    if (f.talle && !hasStockForFilter(p, { talle: f.talle })) return false;
    return true;
  });

  const stockPriority = (p) => {
    if (!f.incluirAgotados) return 0;
    const ok = f.talle ? hasStockForFilter(p, { talle: f.talle }) : totalStock(p) > 0;
    return ok ? 0 : 1;
  };

  // En el orden por defecto, mostrar primero los productos con foto cargada
  const photoPriority = (p) => (p.imagenes && p.imagenes.length > 0 ? 0 : 1);

  if (f.orden === "nombre") {
    list.sort((a, b) => stockPriority(a) - stockPriority(b) || (a.nombre || "").localeCompare(b.nombre || "", "es"));
  } else if (f.orden === "precio-asc") {
    list.sort((a, b) => stockPriority(a) - stockPriority(b) || minPrice(a, f.talle) - minPrice(b, f.talle));
  } else if (f.orden === "precio-desc") {
    list.sort((a, b) => stockPriority(a) - stockPriority(b) || minPrice(b, f.talle) - minPrice(a, f.talle));
  } else if (f.orden === "nuevos") {
    list.sort((a, b) => stockPriority(a) - stockPriority(b) || photoPriority(a) - photoPriority(b) || (b.nuevo ? 1 : 0) - (a.nuevo ? 1 : 0) || new Date(b.creadoEn || 0) - new Date(a.creadoEn || 0));
  } else {
    list.sort((a, b) => stockPriority(a) - stockPriority(b) || photoPriority(a) - photoPriority(b));
  }

  storeState.filtered = list;
  return list;
}

export function renderResultsHeader() {
  const el = $("#results-summary");
  if (!el) return;
  const f = storeState.filters;
  const n = storeState.filtered.length;

  const talleTxt = f.talle ? ` en talle ${f.talle}` : "";
  const stockTxt = f.incluirAgotados ? "encontrados" : "disponibles";
  el.textContent = n === 1
    ? `1 modelo ${f.incluirAgotados ? "encontrado" : "disponible"}${talleTxt}`
    : `${n} modelos ${stockTxt}${talleTxt}`;
}

export function initSmartStickyBar() {
  const bar = $("#catalog-sticky-bar");
  const waFloat = $("#wa-float");
  if (!bar) return;

  let lastY = window.scrollY || 0;
  let ticking = false;

  const update = () => {
    ticking = false;
    const y = window.scrollY || 0;
    const isMobile = window.innerWidth <= 860;
    const drawerOpen = $("#filters-drawer")?.classList.contains("open");
    const searchFocused = document.activeElement === $("#f-search");
    const hasSearchText = !!($("#f-search")?.value || "").trim();

    if (waFloat) {
      waFloat.classList.toggle("is-visible", !isMobile || y > 220);
    }

    if (!isMobile || drawerOpen || searchFocused || hasSearchText) {
      bar.classList.remove("is-compact");
      lastY = y;
      return;
    }

    if (y > 180 && y > lastY + 8) {
      bar.classList.add("is-compact");
    } else if (y < lastY - 8 || y <= 140) {
      bar.classList.remove("is-compact");
    }
    lastY = y;
  };

  window.addEventListener("scroll", () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }, { passive: true });
  window.addEventListener("resize", update, { passive: true });
  update();
}

export function initFilterEvents(onChange) {
  const searchInp = $("#f-search");
  const searchClear = $("#f-search-clear");
  if (searchInp) {
    searchInp.addEventListener("input", () => {
      storeState.filters.q = searchInp.value;
      if (searchClear) searchClear.classList.toggle("hidden", !searchInp.value);
      onChange(true);
    });
  }
  if (searchClear) {
    searchClear.addEventListener("click", () => {
      storeState.filters.q = "";
      if (searchInp) { searchInp.value = ""; searchInp.focus(); }
      searchClear.classList.add("hidden");
      onChange(true);
    });
  }

  const bindSelect = (sel, key) => {
    const el = $(sel);
    if (!el) return;
    el.addEventListener("change", () => {
      storeState.filters[key] = el.value;
      onChange(true);
    });
  };
  bindSelect("#f-categoria", "cat");
  bindSelect("#f-tela", "tela");
  bindSelect("#f-orden", "orden");

  const offerBtn = $("#f-ofertas-btn");
  if (offerBtn) {
    offerBtn.addEventListener("click", () => {
      storeState.filters.soloOfertas = !storeState.filters.soloOfertas;
      onChange(true);
    });
  }

  const favChip = $("#f-favoritos-btn");
  if (favChip) {
    favChip.addEventListener("click", () => {
      storeState.filters.soloFavoritos = !storeState.filters.soloFavoritos;
      onChange(true);
    });
  }

  const oosToggle = $("#f-agotados");
  if (oosToggle) {
    oosToggle.addEventListener("change", () => {
      storeState.filters.incluirAgotados = oosToggle.checked;
      buildFilterOptions(onChange);
      onChange(true);
    });
  }

  const filtersToggle = $("#filters-toggle");
  const filtersPanel = $("#filters-drawer");
  if (filtersToggle && filtersPanel) {
    filtersToggle.addEventListener("click", () => {
      const open = filtersPanel.classList.toggle("open");
      filtersToggle.setAttribute("aria-expanded", String(open));
      if (open) $("#catalog-sticky-bar")?.classList.remove("is-compact");
    });
  }

  const shareSearchBtn = $("#share-search-btn");
  if (shareSearchBtn) {
    shareSearchBtn.addEventListener("click", async () => {
      const url = location.href;
      const t = storeState.filters.talle;
      if (navigator.share) {
        try {
          await navigator.share({
            title: t ? `Talle ${t} · ${storeState.config.nombreTienda || "UniformAR"}` : (storeState.config.nombreTienda || "UniformAR"),
            url
          });
          return;
        } catch (e) {
          if (e && e.name === "AbortError") return;
        }
      }
      try {
        await navigator.clipboard.writeText(url);
        toast(t ? `Link de talle ${t} copiado ✓` : "Link del catálogo copiado ✓");
      } catch (e) {
        toast("Copiá el enlace desde la barra del navegador.", true);
      }
    });
  }
}
