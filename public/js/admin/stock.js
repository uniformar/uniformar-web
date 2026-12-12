import { escHtml, escAttr, formatDateTime } from "../shared/format.js";
import { $, toast } from "../shared/ui.js";
import { getProductTalles } from "../shared/stock.js";
import { state, callAdminApi, notifyRefresh } from "./state.js";
import { movLabel } from "./dashboard.js";

export function populateAjustePicker() {
  const sel = $("#aj-producto");
  sel.innerHTML =
    `<option value="">Elegí un producto…</option>` +
    state.products.map((p) => `<option value="${escAttr(p.id)}">${escHtml(p.nombre)}</option>`).join("");
  $("#aj-talle").innerHTML = "";
  $("#aj-actual").value = "";
}

export function renderMovimientos() {
  const cont = $("#mov-container");
  const recientes = [...state.movimientos].sort((a, b) => new Date(b.fecha) - new Date(a.fecha)).slice(0, 80);
  if (!recientes.length) {
    cont.innerHTML = `<p style="color:var(--muted);">Todavía no hay movimientos de stock registrados.</p>`;
    return;
  }
  cont.innerHTML = `<div style="overflow-x:auto;"><table class="mov-table">
    <thead><tr><th>Fecha</th><th>Tipo</th><th>Producto</th><th>Talle</th><th>Cantidad</th><th>Motivo</th></tr></thead>
    <tbody>${recientes
      .map(
        (m) => `
      <tr>
        <td>${escHtml(formatDateTime(m.fecha))}</td>
        <td><span class="mov-tipo ${escHtml(m.tipo)}">${escHtml(movLabel(m.tipo))}</span></td>
        <td>${escHtml(m.productoNombre || "")}</td><td>${escHtml(m.talle || "")}</td>
        <td>${m.cantidad > 0 ? "+" : ""}${m.cantidad}</td><td>${escHtml(m.motivo || "")}</td>
      </tr>`
      )
      .join("")}</tbody>
  </table></div>`;
}

export function renderRestockTable(threshold) {
  const cont = $("#restock-container");
  if (!cont) return;
  const rows = [];
  state.products.forEach((p) => {
    getProductTalles(p).forEach((t) => {
      const stock = Number(t.stock) || 0;
      if (stock <= threshold) {
        rows.push({
          producto: p.nombre || "(sin nombre)",
          talle: t.talle || "—",
          stock
        });
      }
    });
  });
  rows.sort((a, b) => a.stock - b.stock);

  if (!rows.length) {
    cont.innerHTML = `<p style="color:var(--muted);padding:10px 0;">✓ Ningún talle está por debajo de ${threshold} unidades. No hay nada urgente para reponer.</p>`;
    return;
  }
  const trHtml = rows
    .map((r) => {
      const estado = r.stock === 0 ? "agotado" : "bajo";
      const label = r.stock === 0 ? "Agotado" : `${r.stock} unidad(es)`;
      return `<tr class="${estado}"><td>${escHtml(r.producto)}</td><td>${escHtml(r.talle)}</td><td><span class="stock-pill ${estado}">${escHtml(label)}</span></td></tr>`;
    })
    .join("");
  cont.innerHTML = `
    <table class="restock-table"><thead><tr><th>Producto</th><th>Talle</th><th>Stock</th></tr></thead><tbody>${trHtml}</tbody></table>
    <button class="btn btn-outline btn-sm" id="restock-copy" type="button" style="margin-top:12px;">📋 Copiar pedido para el proveedor</button>`;
  $("#restock-copy").addEventListener("click", () => {
    const texto =
      "Pedido de reposición — UniformAR\n" +
      rows
        .map((r) => `• ${r.producto} — talle ${r.talle} (${r.stock === 0 ? "agotado" : "quedan " + r.stock})`)
        .join("\n");
    navigator.clipboard.writeText(texto).then(
      () => toast("Copiado. Pegalo en el chat de tu proveedor."),
      () => toast("No se pudo copiar automáticamente.", true)
    );
  });
}

export function initStockEvents() {
  $("#aj-producto").addEventListener("change", () => {
    const p = state.products.find((x) => x.id === $("#aj-producto").value);
    const talles = getProductTalles(p);
    $("#aj-talle").innerHTML = talles
      .map((t) => `<option value="${escAttr(t.talle)}">${escHtml(t.talle)}</option>`)
      .join("");
    $("#aj-talle").dispatchEvent(new Event("change"));
  });

  $("#aj-talle").addEventListener("change", () => {
    const p = state.products.find((x) => x.id === $("#aj-producto").value);
    const t = getProductTalles(p).find((tt) => tt.talle === $("#aj-talle").value);
    $("#aj-actual").value = t ? t.stock : "";
  });

  $("#aj-confirmar").addEventListener("click", async () => {
    const productoId = $("#aj-producto").value;
    const talle = $("#aj-talle").value;
    const nuevoStock = $("#aj-nuevo").value;
    const motivo = $("#aj-motivo").value;
    if (!productoId || !talle) { toast("Elegí producto y talle", true); return; }
    if (nuevoStock === "" || Number(nuevoStock) < 0) { toast("Ingresá el nuevo stock", true); return; }
    try {
      const res = await callAdminApi("/api/ajustar-stock", { productoId, talle, nuevoStock, motivo });
      const p = state.products.find((x) => x.id === productoId);
      const t = getProductTalles(p).find((tt) => tt.talle === talle);
      if (t) t.stock = Number(res.stock);
      if (res.movimiento) state.movimientos.push(res.movimiento);
      $("#aj-actual").value = res.stock;
      $("#aj-nuevo").value = "";
      $("#aj-motivo").value = "";
      notifyRefresh("stock");
      toast("Stock actualizado ✓");
    } catch (err) {
      toast(err.message || "No se pudo ajustar el stock", true, true);
    }
  });

  $("#restock-threshold").addEventListener("change", () =>
    renderRestockTable(Number($("#restock-threshold").value) || 0)
  );
}
