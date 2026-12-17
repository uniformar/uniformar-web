import { fmt, escHtml, esDelMesActual, formatDateTime } from "../shared/format.js";
import { $, $$ } from "../shared/ui.js";
import { getProductTalles, totalStock } from "../shared/stock.js";
import { state } from "./state.js";

const MOV_LABELS = {
  VENTA: "VENTA",
  COMPRA: "COMPRA",
  AJUSTE_POSITIVO: "AJUSTE +",
  AJUSTE_NEGATIVO: "AJUSTE −",
  ANULACION_VENTA: "ANULACIÓN",
  CAMBIO_ENTRADA: "CAMBIO IN",
  CAMBIO_SALIDA: "CAMBIO OUT"
};

let onOpenProductFilter = null;

export function setDashboardNavigateCallback(fn) {
  onOpenProductFilter = fn;
}

export function movLabel(tipo) {
  return MOV_LABELS[tipo] || String(tipo || "").replace("_", " ");
}

export function movRowHtml(m) {
  const fecha = formatDateTime(m.fecha);
  const signo = m.cantidad > 0 ? "+" : "";
  return `<div class="alert-row">
    <span><span class="mov-tipo ${escHtml(m.tipo)}">${escHtml(movLabel(m.tipo))}</span> ${escHtml(m.productoNombre)} · Talle ${escHtml(m.talle)}</span>
    <span>${signo}${m.cantidad} · ${escHtml(fecha)}</span>
  </div>`;
}

function renderCatalogHealth() {
  const box = $("#dash-health");
  if (!box) return;

  const sinFoto = state.products.filter((p) => !p.imagenes || !p.imagenes.length);
  const sinCosto = state.products.filter((p) => !(Number(p.costo) > 0));
  const ocultosConStock = state.products.filter((p) => p.activo === false && totalStock(p) > 0);

  const items = [
    {
      key: "sinfoto",
      label: "Productos sin foto cargada",
      desc: "Aparecen sin imagen en la tienda y en Despacho.",
      count: sinFoto.length,
      tone: "warn"
    },
    {
      key: "sincosto",
      label: "Productos sin costo ($0)",
      desc: "Sin costo cargado la ganancia estimada y el margen en Reportes salen inflados.",
      count: sinCosto.length,
      tone: "warn"
    },
    {
      key: "ocultosstock",
      label: "Productos ocultos con stock físico",
      desc: "Tenés unidades guardadas pero están ocultas al público.",
      count: ocultosConStock.length,
      tone: "info"
    }
  ];

  const totalPendientes = items.reduce((s, i) => s + i.count, 0);
  if (totalPendientes === 0) {
    box.innerHTML = `<p style="color:#1E9E6A;font-weight:600;margin:0;">✓ Tu catálogo está impecable: todos los productos tienen foto, costo y visibilidad consistente.</p>`;
    return;
  }

  box.innerHTML = items
    .filter((i) => i.count > 0)
    .map(
      (i) => `
      <div class="alert-row" style="flex-wrap:wrap;">
        <div style="flex:1;min-width:200px;">
          <strong>${escHtml(i.label)}</strong>
          <div style="font-size:.78rem;color:var(--muted);">${escHtml(i.desc)}</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="a-pill ${i.tone === "warn" ? "bajo" : ""}" style="${i.tone === "info" ? "background:#DCEAF5;color:#164A73;" : ""}">${i.count}</span>
          <button class="btn btn-outline btn-sm" data-health-go="${i.key}" type="button">Revisar →</button>
        </div>
      </div>`
    )
    .join("");

  $$("[data-health-go]", box).forEach((btn) =>
    btn.addEventListener("click", () => {
      if (typeof onOpenProductFilter === "function") {
        onOpenProductFilter(btn.getAttribute("data-health-go"));
      }
    })
  );
}

export function renderDashboard() {
  const umbral = Number(state.config.stockBajoUmbral) || 3;
  const ventasActivas = state.ventas.filter((v) => !v.anulada);
  const ventasMes = ventasActivas.filter((v) => esDelMesActual(v.fecha));
  const totalVentasMes = ventasMes.reduce((s, v) => s + (v.total || 0), 0);
  const gananciaMes = ventasMes.reduce((s, v) => s + (v.ganancia || 0), 0);
  const productosVendidosMes = ventasMes.reduce(
    (s, v) => s + (v.items || []).reduce((s2, it) => s2 + (it.cantidad || 0), 0),
    0
  );
  const comprasDelMes = state.compras.filter((c) => esDelMesActual(c.fecha));
  const gastoComprasMes = comprasDelMes.reduce((s, c) => s + (c.total || 0), 0);

  let sinStock = 0, stockBajo = 0;
  state.products.forEach((p) => {
    getProductTalles(p).forEach((t) => {
      const st = Number(t.stock) || 0;
      if (st <= 0) sinStock++;
      else if (st <= umbral) stockBajo++;
    });
  });

  const cards = [
    { label: "Ventas del mes", value: fmt.format(totalVentasMes), cls: "" },
    { label: "Cantidad de ventas (mes)", value: ventasMes.length, cls: "" },
    { label: "Prendas vendidas (mes)", value: productosVendidosMes, cls: "" },
    { label: "Ganancia estimada (mes)", value: fmt.format(gananciaMes), cls: "good" },
    { label: "Gastado en compras (mes)", value: fmt.format(gastoComprasMes), cls: "" },
    { label: "Stock bajo", value: stockBajo, cls: stockBajo ? "warn" : "" },
    { label: "Sin stock", value: sinStock, cls: sinStock ? "danger" : "" },
    { label: "Productos activos", value: state.products.filter((p) => p.activo !== false).length, cls: "" }
  ];
  $("#dash-cards").innerHTML = cards
    .map((c) => `<div class="dash-card ${c.cls}"><div class="dc-label">${escHtml(c.label)}</div><div class="dc-value">${escHtml(c.value)}</div></div>`)
    .join("");

  renderCatalogHealth();

  const alertas = [];
  state.products.forEach((p) => {
    getProductTalles(p).forEach((t) => {
      const st = Number(t.stock) || 0;
      if (st <= umbral) alertas.push({ producto: p.nombre, talle: t.talle, stock: st });
    });
  });
  alertas.sort((a, b) => a.stock - b.stock);

  const alertBox = $("#dash-alerts");
  if (!alertas.length) {
    alertBox.innerHTML = `<p style="color:var(--muted);">✓ No hay alertas de stock por ahora.</p>`;
  } else {
    alertBox.innerHTML =
      alertas
        .slice(0, 12)
        .map(
          (a) => `
      <div class="alert-row">
        <span>${escHtml(a.producto)} — Talle ${escHtml(a.talle)}</span>
        <span class="a-pill ${a.stock === 0 ? "agotado" : "bajo"}">${a.stock === 0 ? "Sin stock" : a.stock + " unidad(es)"}</span>
      </div>`
        )
        .join("") +
      (alertas.length > 12
        ? `<p style="font-size:.8rem;color:var(--muted);margin-top:8px;">y ${alertas.length - 12} más — mirá la pestaña Stock para el listado completo.</p>`
        : "");
  }

  const recientes = [...state.movimientos].sort((a, b) => new Date(b.fecha) - new Date(a.fecha)).slice(0, 8);
  $("#dash-recent-mov").innerHTML = recientes.length
    ? recientes.map(movRowHtml).join("")
    : `<p style="color:var(--muted);">Todavía no hay movimientos registrados.</p>`;

  $("#tab-count-productos").textContent = state.products.length ? "(" + state.products.length + ")" : "";
}
