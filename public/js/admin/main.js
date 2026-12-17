import { $, $$, toast } from "../shared/ui.js";
import { state, callAdminApi, onRefresh } from "./state.js";
import { initAuth } from "./auth.js";
import { renderMigrationBanner } from "./media.js";
import { renderQuickDesk, initQuickDeskEvents } from "./quick-desk.js";
import { renderDashboard, setDashboardNavigateCallback } from "./dashboard.js";
import { populateVentaPicker, renderVentasRecientes, initSalesEvents } from "./sales.js";
import {
  populateCompraPicker,
  renderComprasCards,
  renderComprasRecientes,
  renderProveedoresPanel,
  updateProveedoresDatalist,
  initPurchasesEvents
} from "./purchases.js";
import { populateAjustePicker, renderMovimientos, renderRestockTable, initStockEvents } from "./stock.js";
import { renderClientesPanel, renderClientesCards, updateClientesDatalist, initClientsEvents } from "./clients.js";
import { renderCategoriasPanel, initCategoriesEvents } from "./categories.js";
import { renderProductList, populateBulkPriceFilters, setProductQuickFilter, initProductsEvents } from "./products.js";
import { renderReportes, initReportsEvents } from "./reports.js";
import { renderConfig, initSettingsEvents } from "./settings.js";
import { initCsvImportEvents } from "./csv-import.js";

function switchTab(tabName) {
  $$(".tab-btn").forEach((b) => b.classList.toggle("active", b.getAttribute("data-tab") === tabName));
  $$(".tab-panel").forEach((p) => p.classList.add("hidden"));
  const target = $("#tab-" + tabName);
  if (target) target.classList.remove("hidden");

  // Mostrar el ticket flotante solo si estamos en Despacho Rápido
  const dock = $("#qd-dock");
  if (dock && tabName !== "despacho") {
    dock.classList.add("hidden");
  } else if (tabName === "despacho") {
    renderQuickDesk();
  }
}

function initTabs() {
  $$(".tab-btn").forEach((btn) =>
    btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tab")))
  );
  const params = new URLSearchParams(location.search);
  if (params.get("reporte") === "1") {
    switchTab("stock");
  }
}

function renderAllViews() {
  renderQuickDesk();
  renderConfig();
  renderProductList();
  populateBulkPriceFilters();
  renderDashboard();
  populateVentaPicker();
  populateAjustePicker();
  populateCompraPicker();
  renderMovimientos();
  renderVentasRecientes();
  renderComprasCards();
  renderComprasRecientes();
  renderProveedoresPanel();
  updateProveedoresDatalist();
  renderClientesPanel();
  renderClientesCards();
  updateClientesDatalist();
  renderCategoriasPanel();
  renderReportes();
  renderRestockTable(Number($("#restock-threshold").value) || 0);
  renderMigrationBanner(loadAdminData);
}

async function loadAdminData() {
  try {
    const data = await callAdminApi("/api/admin-data", {});
    state.config = data.config || {};
    state.products = data.products || [];
    state.movimientos = data.movimientos || [];
    state.ventas = data.ventas || [];
    state.compras = data.compras || [];
    state.proveedores = data.proveedores || [];
    state.clientes = data.clientes || [];
    state.categorias = data.categorias || [];
    state.mediaStats = data.mediaStats || { totalInline: 0, totalUrl: 0 };
    state.loaded = true;

    if (!$("#rep-desde").value) {
      const hoy = new Date();
      $("#rep-desde").value = new Date(hoy.getFullYear(), hoy.getMonth(), 1).toISOString().slice(0, 10);
      $("#rep-hasta").value = hoy.toISOString().slice(0, 10);
    }
    if (!$("#co-fecha").value) {
      $("#co-fecha").value = new Date().toISOString().slice(0, 10);
    }
    renderAllViews();
    if (data.schemaMigratedNow) {
      toast("Catálogo migrado automáticamente a estructura v2 con respaldo previo (backup_pre_schema_v2) ✓", false, true);
    } else if (data.sizesNormalizedNow) {
      toast("Talles unificados (XXL → 2XL) con respaldo previo automático ✓", false, true);
    }
  } catch (err) {
    state.loaded = false;
    toast(
      "No se pudo cargar la información: " + err.message + ". Recargá la página e intentá de nuevo.",
      true,
      true
    );
  }
}

onRefresh(() => renderAllViews());

initTabs();
setDashboardNavigateCallback((filtro) => {
  switchTab("productos");
  setProductQuickFilter(filtro);
});
initQuickDeskEvents();
initSalesEvents();
initPurchasesEvents();
initStockEvents();
initClientsEvents();
initCategoriesEvents();
initProductsEvents();
initReportsEvents();
initSettingsEvents();
initCsvImportEvents();
initAuth(loadAdminData);
