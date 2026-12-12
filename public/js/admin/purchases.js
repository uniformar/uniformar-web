import { fmt, escHtml, escAttr, uid, esDelMesActual, esDelDiaActual, formatDate } from "../shared/format.js";
import { $, $$, toast } from "../shared/ui.js";
import { state, callAdminApi, notifyRefresh } from "./state.js";

export function populateCompraPicker() {
  const sel = $("#co-producto");
  sel.innerHTML =
    `<option value="">Elegí un producto…</option>` +
    state.products.map((p) => `<option value="${escAttr(p.id)}">${escHtml(p.nombre)}</option>`).join("");
  $("#co-color").innerHTML = "";
  $("#co-talle").innerHTML = "";
  $("#co-costo").value = "";
}

export function renderCartCompra() {
  const has = state.cartCompra.length > 0;
  $("#cocart-table").style.display = has ? "" : "none";
  $("#cocart-total-wrap").classList.toggle("hidden", !has);
  $("#co-confirmar").disabled = !has;
  $("#cocart-body").innerHTML = state.cartCompra
    .map(
      (i, idx) => `
    <tr>
      <td>${escHtml(i.productoNombre)}</td><td>${escHtml(i.colorNombre)}</td><td>${escHtml(i.talle)}</td><td>${i.cantidad}</td>
      <td>${fmt.format(i.costoUnitario)}</td><td>${fmt.format(i.costoUnitario * i.cantidad)}</td>
      <td><button class="btn btn-danger btn-sm" data-rmcocart="${idx}" type="button">✕</button></td>
    </tr>`
    )
    .join("");
  $$("[data-rmcocart]").forEach((b) =>
    b.addEventListener("click", () => {
      state.cartCompra.splice(+b.getAttribute("data-rmcocart"), 1);
      renderCartCompra();
    })
  );
  const total = state.cartCompra.reduce((s, i) => s + i.costoUnitario * i.cantidad, 0);
  $("#cocart-total").textContent = fmt.format(total);
}

export function renderComprasCards() {
  const comprasMes = state.compras.filter((c) => esDelMesActual(c.fecha));
  const comprasHoy = state.compras.filter((c) => esDelDiaActual(c.fecha));
  const gastoMes = comprasMes.reduce((s, c) => s + (c.total || 0), 0);
  const cards = [
    { label: "Compras del mes", value: comprasMes.length },
    { label: "Gastado el mes", value: fmt.format(gastoMes) },
    { label: "Compras hoy", value: comprasHoy.length },
    { label: "Proveedores", value: state.proveedores.length }
  ];
  $("#compras-cards").innerHTML = cards
    .map((c) => `<div class="dash-card"><div class="dc-label">${escHtml(c.label)}</div><div class="dc-value">${escHtml(c.value)}</div></div>`)
    .join("");
}

export function renderComprasRecientes() {
  const recientes = [...state.compras].sort((a, b) => new Date(b.fecha) - new Date(a.fecha)).slice(0, 15);
  $("#compras-recientes").innerHTML = recientes.length
    ? recientes
        .map(
          (c) => `
      <div class="venta-row-recent">
        <span>${escHtml(formatDate(c.fecha))} — ${escHtml(c.proveedorNombre)} — ${(c.items || []).map((i) => `${escHtml(i.productoNombre)} (${escHtml(i.color)}/${escHtml(i.talle)}) x${i.cantidad}`).join(", ")}</span>
        <strong>${fmt.format(c.total)}</strong>
      </div>`
        )
        .join("")
    : `<p style="color:var(--muted);">Todavía no cargaste ninguna compra.</p>`;
}

export function updateProveedoresDatalist() {
  $("#proveedores-list").innerHTML = state.proveedores
    .map((p) => `<option value="${escAttr(p.nombre)}">`)
    .join("");
}

async function guardarProveedores() {
  try {
    await callAdminApi("/api/guardar-proveedores", { proveedores: state.proveedores });
    renderProveedoresPanel();
    renderComprasCards();
    updateProveedoresDatalist();
    toast("Proveedores guardados ✓");
  } catch (err) {
    toast(err.message || "No se pudieron guardar los proveedores", true, true);
  }
}

export function renderProveedoresPanel() {
  const cont = $("#proveedores-list-panel");
  if (!state.proveedores.length) {
    cont.innerHTML = `<p style="color:var(--muted);">Todavía no cargaste proveedores. Se crean solos al registrar una compra, o podés agregarlos acá.</p>`;
    return;
  }
  cont.innerHTML = `<div id="prov-rows">${state.proveedores
    .map(
      (p, i) => `
    <div class="product-row" data-provrow="${i}">
      <div style="flex:1;display:grid;grid-template-columns:1.2fr 1fr 1.4fr;gap:8px;">
        <input class="prov-nombre" value="${escAttr(p.nombre || "")}" placeholder="Nombre">
        <input class="prov-telefono" value="${escAttr(p.telefono || "")}" placeholder="Teléfono">
        <input class="prov-notas" value="${escAttr(p.notas || "")}" placeholder="Notas">
      </div>
      <button class="btn btn-danger btn-sm" data-rmprov="${i}" type="button">Eliminar</button>
    </div>`
    )
    .join("")}</div>
    <button class="btn btn-navy btn-sm" id="prov-save-btn" type="button" style="margin-top:12px;">Guardar proveedores</button>`;

  $$("[data-rmprov]", cont).forEach((b) =>
    b.addEventListener("click", () => {
      if (!confirm("¿Eliminar este proveedor?")) return;
      state.proveedores.splice(+b.getAttribute("data-rmprov"), 1);
      guardarProveedores();
    })
  );
  $("#prov-save-btn").addEventListener("click", () => {
    $$("[data-provrow]", cont).forEach((row, i) => {
      if (!state.proveedores[i]) return;
      state.proveedores[i].nombre = $(".prov-nombre", row).value.trim();
      state.proveedores[i].telefono = $(".prov-telefono", row).value.trim();
      state.proveedores[i].notas = $(".prov-notas", row).value.trim();
    });
    guardarProveedores();
  });
}

export function initPurchasesEvents() {
  $("#co-producto").addEventListener("change", () => {
    const p = state.products.find((x) => x.id === $("#co-producto").value);
    const colorSel = $("#co-color");
    colorSel.innerHTML = (p ? p.colores || [] : [])
      .map((c) => `<option value="${escAttr(c.nombre)}">${escHtml(c.nombre)}</option>`)
      .join("");
    colorSel.dispatchEvent(new Event("change"));
    $("#co-costo").value = p && p.costo ? p.costo : "";
  });

  $("#co-color").addEventListener("change", () => {
    const p = state.products.find((x) => x.id === $("#co-producto").value);
    const c = p && (p.colores || []).find((cc) => cc.nombre === $("#co-color").value);
    $("#co-talle").innerHTML = (c ? c.talles || [] : [])
      .map((t) => `<option value="${escAttr(t.talle)}">${escHtml(t.talle)} (stock actual: ${t.stock})</option>`)
      .join("");
  });

  $("#co-add").addEventListener("click", () => {
    const p = state.products.find((x) => x.id === $("#co-producto").value);
    if (!p) { toast("Elegí un producto", true); return; }
    const colorNombre = $("#co-color").value;
    const talle = $("#co-talle").value;
    if (!colorNombre || !talle) { toast("Elegí color y talle", true); return; }
    const cantidad = Number($("#co-cantidad").value) || 1;
    const costoUnitario = Number($("#co-costo").value) || 0;
    state.cartCompra.push({ productoId: p.id, productoNombre: p.nombre, colorNombre, talle, cantidad, costoUnitario });
    renderCartCompra();
  });

  $("#co-confirmar").addEventListener("click", async () => {
    const proveedorNombre = $("#co-proveedor").value.trim();
    if (!proveedorNombre) { toast("Escribí el nombre del proveedor", true); return; }
    if (!state.cartCompra.length) return;
    $("#co-confirmar").disabled = true;
    try {
      const data = await callAdminApi("/api/registrar-compra", {
        items: state.cartCompra,
        proveedorNombre,
        proveedorTelefono: "",
        fecha: $("#co-fecha").value,
        notas: $("#co-notas").value
      });
      state.compras.push(data.compra);
      state.proveedores = data.proveedores;
      data.compra.items.forEach((it) => {
        const p = state.products.find((x) => x.id === it.productoId);
        const c = p && (p.colores || []).find((cc) => cc.nombre === it.color);
        const t = c && (c.talles || []).find((tt) => tt.talle === it.talle);
        if (t) t.stock += it.cantidad;
        if (p) p.costo = it.costoUnitario;
        state.movimientos.push({
          tipo: "COMPRA",
          productoNombre: it.productoNombre,
          color: it.color,
          talle: it.talle,
          cantidad: it.cantidad,
          motivo: "Compra a " + proveedorNombre,
          fecha: data.compra.fecha
        });
      });
      state.cartCompra = [];
      $("#co-notas").value = "";
      renderCartCompra();
      notifyRefresh("purchase");
      toast(`Compra registrada: ${fmt.format(data.compra.total)} ✓`);
    } catch (err) {
      toast(err.message || "No se pudo registrar la compra", true, true);
    } finally {
      $("#co-confirmar").disabled = state.cartCompra.length === 0;
    }
  });

  $("#prov-new-btn").addEventListener("click", () => {
    state.proveedores.push({ id: uid("prov"), nombre: "", telefono: "", notas: "", creadoEn: new Date().toISOString() });
    renderProveedoresPanel();
  });
}
