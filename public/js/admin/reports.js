import { fmt, escHtml, canonicalTalle, sortTalles } from "../shared/format.js";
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

function renderRotacionPorTalle(ventasRango) {
  const cont = $("#rep-talles");
  if (!cont) return;

  const porTalle = new Map();
  let totalUnidades = 0;

  ventasRango.forEach((v) =>
    (v.items || []).forEach((it) => {
      const talle = canonicalTalle(it.talle) || "Sin talle";
      const cant = Number(it.cantidad) || 0;
      const tot = cant * (Number(it.precioUnitario) || 0);
      const cur = porTalle.get(talle) || { cantidad: 0, total: 0 };
      cur.cantidad += cant;
      cur.total += tot;
      porTalle.set(talle, cur);
      totalUnidades += cant;
    })
  );

  if (!totalUnidades) {
    cont.innerHTML = `<p style="color:var(--muted);">Sin ventas registradas en este período para calcular la curva de talles.</p>`;
    return;
  }

  const orderedKeys = sortTalles([...porTalle.keys()]);
  const maxCant = Math.max(...[...porTalle.values()].map((d) => d.cantidad), 1);

  cont.innerHTML = `
    <div class="rep-bars">
      ${orderedKeys
        .map((talle) => {
          const d = porTalle.get(talle);
          const pctTotal = Math.round((d.cantidad / totalUnidades) * 100);
          const barW = Math.max(4, Math.round((d.cantidad / maxCant) * 100));
          return `
          <div class="rep-bar-row">
            <span class="rep-bar-label">${escHtml(talle)}</span>
            <div class="rep-bar-track">
              <div class="rep-bar-fill" style="width:${barW}%;"></div>
            </div>
            <span class="rep-bar-val"><strong>${d.cantidad}</strong> u. (${pctTotal}%) · ${fmt.format(d.total)}</span>
          </div>`;
        })
        .join("")}
    </div>`;
}

function renderMargenPorProducto(ventasRango) {
  const cont = $("#rep-productos");
  if (!cont) return;

  const porProducto = new Map();
  ventasRango.forEach((v) =>
    (v.items || []).forEach((it) => {
      const prod = state.products.find((p) => p.id === it.productoId || p.legacyProductId === it.productoId);
      const costoUnit = it.costoUnitario != null && it.costoUnitario !== ""
        ? Number(it.costoUnitario) || 0
        : (prod ? Number(prod.costo) || 0 : 0);
      const cant = Number(it.cantidad) || 0;
      const fact = cant * (Number(it.precioUnitario) || 0);
      const costo = cant * costoUnit;

      const cur = porProducto.get(it.productoNombre) || { cantidad: 0, total: 0, costo: 0 };
      cur.cantidad += cant;
      cur.total += fact;
      cur.costo += costo;
      porProducto.set(it.productoNombre, cur);
    })
  );

  const filas = [...porProducto.entries()].sort((a, b) => b[1].total - a[1].total);
  if (!filas.length) {
    cont.innerHTML = `<p style="color:var(--muted);">Sin datos en este período.</p>`;
    return;
  }

  cont.innerHTML = `<div style="overflow-x:auto;"><table class="mov-table">
    <thead>
      <tr><th>Producto</th><th>Cant.</th><th>Facturación</th><th>Costo</th><th>Ganancia</th><th>Margen</th></tr>
    </thead>
    <tbody>
      ${filas
        .map(([nombre, d]) => {
          const gan = d.total - d.costo;
          const margen = d.total > 0 && d.costo > 0 ? Math.round((gan / d.total) * 100) + "%" : "—";
          return `<tr>
            <td>${escHtml(nombre)}</td>
            <td>${d.cantidad}</td>
            <td>${fmt.format(d.total)}</td>
            <td>${d.costo > 0 ? fmt.format(d.costo) : "—"}</td>
            <td><strong>${fmt.format(gan)}</strong></td>
            <td>${margen}</td>
          </tr>`;
        })
        .join("")}
    </tbody>
  </table></div>`;
}

export function renderReportes() {
  const { desde, hasta } = rangoFechasReporte();
  const ventasRango = state.ventas.filter((v) => !v.anulada && enRango(v.fecha, desde, hasta));
  const comprasRango = state.compras.filter((c) => enRango(c.fecha, desde, hasta));
  const totalVentas = ventasRango.reduce((s, v) => s + (v.total || 0), 0);
  const totalCosto = ventasRango.reduce((s, v) => s + (v.costoTotal || 0), 0);
  const totalGanancia = ventasRango.reduce((s, v) => s + (v.ganancia || 0), 0);
  const totalCompras = comprasRango.reduce((s, c) => s + (c.total || 0), 0);
  const ticketProm = ventasRango.length ? totalVentas / ventasRango.length : 0;
  const prendasVendidas = ventasRango.reduce(
    (s, v) => s + (v.items || []).reduce((s2, it) => s2 + (Number(it.cantidad) || 0), 0),
    0
  );
  const margenGlobal = totalVentas > 0 && totalCosto > 0
    ? Math.round((totalGanancia / totalVentas) * 100) + "%"
    : "—";

  $("#rep-cards").innerHTML = [
    { label: "Facturación", value: fmt.format(totalVentas) },
    { label: "Ganancia estimada", value: fmt.format(totalGanancia), cls: "good" },
    { label: "Margen promedio", value: margenGlobal, cls: "good" },
    { label: "Ticket promedio", value: fmt.format(ticketProm) },
    { label: "Prendas vendidas", value: prendasVendidas },
    { label: "Compras período", value: fmt.format(totalCompras) }
  ]
    .map((c) => `<div class="dash-card ${c.cls || ""}"><div class="dc-label">${escHtml(c.label)}</div><div class="dc-value">${escHtml(c.value)}</div></div>`)
    .join("");

  renderRotacionPorTalle(ventasRango);
  renderMargenPorProducto(ventasRango);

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

  let stockTotal = 0, sinStock = 0, bajoStock = 0, valorCosto = 0, valorVenta = 0;
  const umbral = Number(state.config.stockBajoUmbral) || 3;
  state.products.forEach((p) => {
    const costo = Number(p.costo) || 0;
    getProductTalles(p).forEach((t) => {
      const st = Number(t.stock) || 0;
      const pr = Number(t.precio) || 0;
      stockTotal += st;
      valorCosto += st * costo;
      valorVenta += st * pr;
      if (st <= 0) sinStock++;
      else if (st <= umbral) bajoStock++;
    });
  });

  $("#rep-inventario").innerHTML = [
    { label: "Unidades en stock", value: stockTotal },
    { label: "Capital en stock (costo)", value: fmt.format(valorCosto) },
    { label: "Valor venta potencial", value: fmt.format(valorVenta), cls: "good" },
    { label: "Stock bajo / Sin stock", value: `${bajoStock} / ${sinStock}`, cls: sinStock ? "danger" : (bajoStock ? "warn" : "") }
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
            talle: canonicalTalle(it.talle),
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
            talle: canonicalTalle(it.talle),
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
        talle: canonicalTalle(m.talle),
        cantidad: m.cantidad,
        motivo: m.motivo
      }));
    if (!rows.length) { toast("No hay movimientos en ese período", true); return; }
    descargarCSV("movimientos.csv", rows, ["fecha", "tipo", "producto", "color", "talle", "cantidad", "motivo"]);
  });

  const expInvBtn = $("#rep-export-inventario");
  if (expInvBtn) {
    expInvBtn.addEventListener("click", () => {
      const rows = [];
      state.products.forEach((p) => {
        const costo = Number(p.costo) || 0;
        getProductTalles(p).forEach((t) => {
          const st = Number(t.stock) || 0;
          const pr = Number(t.precio) || 0;
          rows.push({
            sku: p.sku || "",
            producto: p.nombre,
            modeloBase: p.modeloBase || "",
            color: p.color || "",
            tela: p.tela || "",
            categoria: p.categoria || "",
            talle: canonicalTalle(t.talle),
            stock: st,
            costoUnitario: costo,
            precioVenta: pr,
            valorCosto: st * costo,
            valorVenta: st * pr,
            visible: p.activo !== false ? "Sí" : "No"
          });
        });
      });
      if (!rows.length) { toast("No hay inventario cargado", true); return; }
      descargarCSV("inventario-uniformar.csv", rows, [
        "sku", "producto", "modeloBase", "color", "tela", "categoria", "talle",
        "stock", "costoUnitario", "precioVenta", "valorCosto", "valorVenta", "visible"
      ]);
    });
  }
}
