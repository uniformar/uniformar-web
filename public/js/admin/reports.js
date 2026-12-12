import { fmt, escHtml } from "../shared/format.js";
import { $, $$, toast } from "../shared/ui.js";
import { getProductTalles } from "../shared/stock.js";
import { state } from "./state.js";

function rangoFechasReporte() {
  const desde = $("#rep-desde").value ? new Date($("#rep-desde").value + "T00:00:00") : null;
  const hasta = $("#rep-hasta").value ? new Date($("#rep-hasta").value + "T23:59:59") : null;
  return { desde, hasta };
}

function enRango(fechaISO, desde, hasta) {
  const d = new Date(fechaISO);
  if (desde && d < desde) return false;
  if (hasta && d > hasta) return false;
  return true;
}

function tablaSimple(mapa, cols) {
  const filas = [...mapa.entries()].sort((a, b) => b[1].total - a[1].total);
  if (!filas.length) return `<p style="color:var(--muted);">Sin datos en este período.</p>`;
  return `<div style="overflow-x:auto;"><table class="mov-table"><thead><tr><th>${escHtml(cols[0])}</th><th>Cantidad</th><th>Total</th></tr></thead>
    <tbody>${filas.map(([n, d]) => `<tr><td>${escHtml(n)}</td><td>${d.cantidad}</td><td>${fmt.format(d.total)}</td></tr>`).join("")}</tbody></table></div>`;
}

export function renderReportes() {
  const { desde, hasta } = rangoFechasReporte();
  const ventasRango = state.ventas.filter((v) => !v.anulada && enRango(v.fecha, desde, hasta));
  const comprasRango = state.compras.filter((c) => enRango(c.fecha, desde, hasta));
  const totalVentas = ventasRango.reduce((s, v) => s + (v.total || 0), 0);
  const totalGanancia = ventasRango.reduce((s, v) => s + (v.ganancia || 0), 0);
  const totalCompras = comprasRango.reduce((s, c) => s + (c.total || 0), 0);
  const ticketProm = ventasRango.length ? totalVentas / ventasRango.length : 0;

  $("#rep-cards").innerHTML = [
    { label: "Ventas", value: fmt.format(totalVentas) },
    { label: "Ganancia estimada", value: fmt.format(totalGanancia), cls: "good" },
    { label: "Compras", value: fmt.format(totalCompras) },
    { label: "Ticket promedio", value: fmt.format(ticketProm) }
  ]
    .map((c) => `<div class="dash-card ${c.cls || ""}"><div class="dc-label">${escHtml(c.label)}</div><div class="dc-value">${escHtml(c.value)}</div></div>`)
    .join("");

  const porProducto = new Map();
  ventasRango.forEach((v) =>
    (v.items || []).forEach((it) => {
      const cur = porProducto.get(it.productoNombre) || { cantidad: 0, total: 0 };
      cur.cantidad += it.cantidad;
      cur.total += it.cantidad * it.precioUnitario;
      porProducto.set(it.productoNombre, cur);
    })
  );
  $("#rep-productos").innerHTML = tablaSimple(porProducto, ["Producto"]);

  const porCategoria = new Map();
  ventasRango.forEach((v) =>
    (v.items || []).forEach((it) => {
      const prod = state.products.find((p) => p.id === it.productoId || p.legacyProductId === it.productoId);
      const cat = (prod && prod.categoria) || "Sin categoría";
      const cur = porCategoria.get(cat) || { cantidad: 0, total: 0 };
      cur.cantidad += it.cantidad;
      cur.total += it.cantidad * it.precioUnitario;
      porCategoria.set(cat, cur);
    })
  );
  $("#rep-categorias").innerHTML = tablaSimple(porCategoria, ["Categoría"]);

  const porPago = new Map();
  ventasRango.forEach((v) => {
    const fp = v.formaPago || "Sin especificar";
    const cur = porPago.get(fp) || { cantidad: 0, total: 0 };
    cur.cantidad += 1;
    cur.total += v.total || 0;
    porPago.set(fp, cur);
  });
  $("#rep-pagos").innerHTML = tablaSimple(porPago, ["Forma de pago"]);

  let stockTotal = 0, sinStock = 0, bajoStock = 0;
  const umbral = Number(state.config.stockBajoUmbral) || 3;
  state.products.forEach((p) => {
    getProductTalles(p).forEach((t) => {
      const st = Number(t.stock) || 0;
      stockTotal += st;
      if (st <= 0) sinStock++;
      else if (st <= umbral) bajoStock++;
    });
  });
  $("#rep-inventario").innerHTML = [
    { label: "Stock total (unidades)", value: stockTotal },
    { label: "Sin stock", value: sinStock, cls: sinStock ? "danger" : "" },
    { label: "Stock bajo", value: bajoStock, cls: bajoStock ? "warn" : "" },
    { label: "Productos activos", value: state.products.filter((p) => p.activo !== false).length }
  ]
    .map((c) => `<div class="dash-card ${c.cls || ""}"><div class="dc-label">${escHtml(c.label)}</div><div class="dc-value">${escHtml(c.value)}</div></div>`)
    .join("");
}

function descargarCSV(filename, rows, headers) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [headers.map(esc).join(",")]
    .concat(rows.map((r) => headers.map((h) => esc(r[h])).join(",")))
    .join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function initReportsEvents() {
  $("#rep-aplicar").addEventListener("click", renderReportes);
  $$("[data-rango]").forEach((b) =>
    b.addEventListener("click", () => {
      const hoy = new Date();
      const r = b.getAttribute("data-rango");
      if (r === "hoy") {
        $("#rep-desde").value = hoy.toISOString().slice(0, 10);
        $("#rep-hasta").value = hoy.toISOString().slice(0, 10);
      } else if (r === "mes") {
        $("#rep-desde").value = new Date(hoy.getFullYear(), hoy.getMonth(), 1).toISOString().slice(0, 10);
        $("#rep-hasta").value = hoy.toISOString().slice(0, 10);
      } else {
        $("#rep-desde").value = "";
        $("#rep-hasta").value = "";
      }
      renderReportes();
    })
  );

  $("#rep-export-ventas").addEventListener("click", () => {
    const { desde, hasta } = rangoFechasReporte();
    const rows = [];
    state.ventas
      .filter((v) => !v.anulada && enRango(v.fecha, desde, hasta))
      .forEach((v) =>
        (v.items || []).forEach((it) => {
          rows.push({
            fecha: new Date(v.fecha).toLocaleString("es-AR"),
            producto: it.productoNombre,
            color: it.color,
            talle: it.talle,
            cantidad: it.cantidad,
            precioUnitario: it.precioUnitario,
            subtotal: it.cantidad * it.precioUnitario,
            cliente: v.cliente,
            formaPago: v.formaPago
          });
        })
      );
    if (!rows.length) { toast("No hay ventas activas en ese período", true); return; }
    descargarCSV("ventas.csv", rows, ["fecha", "producto", "color", "talle", "cantidad", "precioUnitario", "subtotal", "cliente", "formaPago"]);
  });

  $("#rep-export-compras").addEventListener("click", () => {
    const { desde, hasta } = rangoFechasReporte();
    const rows = [];
    state.compras
      .filter((c) => enRango(c.fecha, desde, hasta))
      .forEach((c) =>
        (c.items || []).forEach((it) => {
          rows.push({
            fecha: new Date(c.fecha).toLocaleString("es-AR"),
            proveedor: c.proveedorNombre,
            producto: it.productoNombre,
            color: it.color,
            talle: it.talle,
            cantidad: it.cantidad,
            costoUnitario: it.costoUnitario,
            subtotal: it.cantidad * it.costoUnitario
          });
        })
      );
    if (!rows.length) { toast("No hay compras en ese período", true); return; }
    descargarCSV("compras.csv", rows, ["fecha", "proveedor", "producto", "color", "talle", "cantidad", "costoUnitario", "subtotal"]);
  });

  $("#rep-export-movimientos").addEventListener("click", () => {
    const { desde, hasta } = rangoFechasReporte();
    const rows = state.movimientos
      .filter((m) => enRango(m.fecha, desde, hasta))
      .map((m) => ({
        fecha: new Date(m.fecha).toLocaleString("es-AR"),
        tipo: m.tipo,
        producto: m.productoNombre,
        color: m.color,
        talle: m.talle,
        cantidad: m.cantidad,
        motivo: m.motivo
      }));
    if (!rows.length) { toast("No hay movimientos en ese período", true); return; }
    descargarCSV("movimientos.csv", rows, ["fecha", "tipo", "producto", "color", "talle", "cantidad", "motivo"]);
  });
}
