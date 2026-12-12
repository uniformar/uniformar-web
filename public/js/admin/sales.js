import { fmt, escHtml, escAttr, formatDateTime } from "../shared/format.js";
import { $, $$, toast } from "../shared/ui.js";
import { state, callAdminApi, notifyRefresh } from "./state.js";

export function populateVentaPicker() {
  const sel = $("#vp-producto");
  sel.innerHTML =
    `<option value="">Elegí un producto…</option>` +
    state.products
      .filter((p) => p.activo !== false)
      .map((p) => `<option value="${escAttr(p.id)}">${escHtml(p.nombre)}</option>`)
      .join("");
  $("#vp-color").innerHTML = "";
  $("#vp-talle").innerHTML = "";
  $("#vp-precio").value = "";
}

export function renderCart() {
  const has = state.cart.length > 0;
  $("#cart-table").style.display = has ? "" : "none";
  $("#cart-total-wrap").classList.toggle("hidden", !has);
  $("#vp-confirmar").disabled = !has;
  $("#cart-body").innerHTML = state.cart
    .map(
      (i, idx) => `
    <tr>
      <td>${escHtml(i.productoNombre)}</td><td>${escHtml(i.colorNombre)}</td><td>${escHtml(i.talle)}</td><td>${i.cantidad}</td>
      <td>${fmt.format(i.precioUnitario)}</td><td>${fmt.format(i.precioUnitario * i.cantidad)}</td>
      <td><button class="btn btn-danger btn-sm" data-rmcart="${idx}" type="button">✕</button></td>
    </tr>`
    )
    .join("");
  $$("[data-rmcart]").forEach((b) =>
    b.addEventListener("click", () => {
      state.cart.splice(+b.getAttribute("data-rmcart"), 1);
      renderCart();
    })
  );
  const total = state.cart.reduce((s, i) => s + i.precioUnitario * i.cantidad, 0);
  $("#cart-total").textContent = fmt.format(total);
}

export function renderVentasRecientes() {
  const recientes = [...state.ventas].sort((a, b) => new Date(b.fecha) - new Date(a.fecha)).slice(0, 15);
  $("#ventas-recientes").innerHTML = recientes.length
    ? recientes
        .map(
          (v) => `
      <div class="venta-row-recent">
        <span>${escHtml(formatDateTime(v.fecha))} — ${(v.items || []).map((i) => `${escHtml(i.productoNombre)} (${escHtml(i.color)}/${escHtml(i.talle)}) x${i.cantidad}`).join(", ")}${v.cliente ? " — " + escHtml(v.cliente) : ""}</span>
        <strong>${fmt.format(v.total)}</strong>
      </div>`
        )
        .join("")
    : `<p style="color:var(--muted);">Todavía no cargaste ninguna venta.</p>`;
}

export function initSalesEvents() {
  $("#vp-producto").addEventListener("change", () => {
    const p = state.products.find((x) => x.id === $("#vp-producto").value);
    const colorSel = $("#vp-color");
    colorSel.innerHTML = (p ? p.colores || [] : [])
      .map((c) => `<option value="${escAttr(c.nombre)}">${escHtml(c.nombre)}</option>`)
      .join("");
    colorSel.dispatchEvent(new Event("change"));
  });

  $("#vp-color").addEventListener("change", () => {
    const p = state.products.find((x) => x.id === $("#vp-producto").value);
    const c = p && (p.colores || []).find((cc) => cc.nombre === $("#vp-color").value);
    const talleSel = $("#vp-talle");
    talleSel.innerHTML = (c ? c.talles || [] : [])
      .map(
        (t) =>
          `<option value="${escAttr(t.talle)}" ${Number(t.stock) <= 0 ? "disabled" : ""}>${escHtml(t.talle)} (stock: ${t.stock})</option>`
      )
      .join("");
    talleSel.dispatchEvent(new Event("change"));
  });

  $("#vp-talle").addEventListener("change", () => {
    const p = state.products.find((x) => x.id === $("#vp-producto").value);
    const c = p && (p.colores || []).find((cc) => cc.nombre === $("#vp-color").value);
    const t = c && (c.talles || []).find((tt) => tt.talle === $("#vp-talle").value);
    $("#vp-precio").value = t ? t.precio : "";
  });

  $("#vp-add").addEventListener("click", () => {
    const p = state.products.find((x) => x.id === $("#vp-producto").value);
    if (!p) { toast("Elegí un producto", true); return; }
    const colorNombre = $("#vp-color").value;
    const talle = $("#vp-talle").value;
    const c = (p.colores || []).find((cc) => cc.nombre === colorNombre);
    const t = c && (c.talles || []).find((tt) => tt.talle === talle);
    if (!t) { toast("Elegí color y talle", true); return; }
    const cantidad = Number($("#vp-cantidad").value) || 1;
    const yaEnCarrito = state.cart
      .filter((i) => i.productoId === p.id && i.colorNombre === colorNombre && i.talle === talle)
      .reduce((s, i) => s + i.cantidad, 0);
    if (cantidad + yaEnCarrito > Number(t.stock)) {
      toast(`Solo quedan ${t.stock} unidad(es) de ese talle.`, true);
      return;
    }
    state.cart.push({
      productoId: p.id,
      productoNombre: p.nombre,
      colorNombre,
      talle,
      cantidad,
      precioUnitario: Number($("#vp-precio").value) || Number(t.precio) || 0
    });
    renderCart();
  });

  $("#vp-confirmar").addEventListener("click", async () => {
    if (!state.cart.length) return;
    const esFiado = $("#vp-fiado").checked;
    if (esFiado && !$("#vp-cliente").value.trim()) {
      toast("Para marcar como fiado, escribí el nombre del cliente.", true);
      return;
    }
    $("#vp-confirmar").disabled = true;
    try {
      const data = await callAdminApi("/api/registrar-venta", {
        items: state.cart,
        clienteNombre: $("#vp-cliente").value,
        formaPago: $("#vp-formapago").value,
        notas: $("#vp-notas").value,
        esFiado
      });
      state.ventas.push(data.venta);
      state.clientes = data.clientes || state.clientes;
      data.venta.items.forEach((it) => {
        const p = state.products.find((x) => x.id === it.productoId);
        const c = p && (p.colores || []).find((cc) => cc.nombre === it.color);
        const t = c && (c.talles || []).find((tt) => tt.talle === it.talle);
        if (t) t.stock -= it.cantidad;
        state.movimientos.push({
          tipo: "VENTA",
          productoNombre: it.productoNombre,
          color: it.color,
          talle: it.talle,
          cantidad: -it.cantidad,
          motivo: "Venta",
          fecha: data.venta.fecha
        });
      });
      state.cart = [];
      $("#vp-cliente").value = "";
      $("#vp-notas").value = "";
      $("#vp-fiado").checked = false;
      renderCart();
      notifyRefresh("sale");
      toast(`Venta registrada: ${fmt.format(data.venta.total)} ✓`);
    } catch (err) {
      toast(err.message || "No se pudo registrar la venta", true, true);
    } finally {
      $("#vp-confirmar").disabled = state.cart.length === 0;
    }
  });
}
