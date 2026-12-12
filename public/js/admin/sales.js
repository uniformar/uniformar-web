import { fmt, escHtml, escAttr, norm, formatDateTime } from "../shared/format.js";
import { $, $$, toast } from "../shared/ui.js";
import { getProductTalles, totalStock } from "../shared/stock.js";
import { state, callAdminApi, notifyRefresh } from "./state.js";

const salesFilter = {
  q: "",
  estado: "todas" // todas | activas | anuladas | cambios
};

export function populateVentaPicker() {
  const sel = $("#vp-producto");
  if (!sel) return;
  const disponibles = state.products.filter((p) => p.activo !== false && totalStock(p) > 0);
  sel.innerHTML =
    `<option value="">Elegí un producto con stock…</option>` +
    disponibles.map((p) => `<option value="${escAttr(p.id)}">${escHtml(p.nombre)}</option>`).join("");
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
      <td>${escHtml(i.productoNombre)}</td><td>${escHtml(i.talle)}</td><td>${i.cantidad}</td>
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
  const cont = $("#ventas-recientes");
  if (!cont) return;

  const q = norm(salesFilter.q.trim());
  const filtradas = [...state.ventas]
    .filter((v) => {
      if (salesFilter.estado === "activas" && v.anulada) return false;
      if (salesFilter.estado === "anuladas" && !v.anulada) return false;
      if (salesFilter.estado === "cambios" && !(v.cambios && v.cambios.length)) return false;
      if (q) {
        const itemsStr = (v.items || []).map((i) => `${i.productoNombre} ${i.talle}`).join(" ");
        const hay = norm(`${itemsStr} ${v.cliente || ""} ${v.formaPago || ""} ${v.notas || ""}`);
        if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
      }
      return true;
    })
    .sort((a, b) => new Date(b.fecha) - new Date(a.fecha))
    .slice(0, 60);

  if (!filtradas.length) {
    cont.innerHTML = `<p style="color:var(--muted);">No hay ventas para mostrar con ese filtro.</p>`;
    return;
  }

  cont.innerHTML = filtradas
    .map((v) => {
      const itemsTxt = (v.items || [])
        .map((i) => `${escHtml(i.productoNombre)} (${escHtml(i.talle)}) x${i.cantidad}`)
        .join(", ");
      const meta = [
        formatDateTime(v.fecha),
        v.formaPago || "",
        v.cliente || "",
        v.esFiado ? "Fiado" : "",
        v.notas || ""
      ].filter(Boolean).join(" · ");

      const cambiosHtml = (v.cambios || []).length
        ? `<div style="font-size:.76rem;color:var(--color-accent-dark);margin-top:3px;">
            ${v.cambios.map((c) => `🔄 Cambio: ${escHtml(c.devuelto.productoNombre)} (${escHtml(c.devuelto.talle)}) → ${escHtml(c.entregado.productoNombre)} (${escHtml(c.entregado.talle)})${c.diferencia ? " · Dif: " + (c.diferencia > 0 ? "+" : "") + fmt.format(c.diferencia) : ""}`).join("<br>")}
          </div>`
        : "";

      const anuladaHtml = v.anulada
        ? `<div style="font-size:.76rem;color:var(--color-danger);margin-top:3px;">Anulada${v.motivoAnulacion ? ": " + escHtml(v.motivoAnulacion) : ""}</div>`
        : "";

      return `
      <div class="venta-row-recent ${v.anulada ? "is-cancelled" : ""}">
        <div style="flex:1;min-width:220px;">
          <div style="font-weight:700;${v.anulada ? "text-decoration:line-through;opacity:.6;" : ""}">
            ${itemsTxt}
            ${v.anulada ? '<span class="a-pill agotado" style="margin-left:6px;">Anulada</span>' : ""}
            ${!v.anulada && (v.cambios || []).length ? '<span class="a-pill bajo" style="margin-left:6px;">Con cambio</span>' : ""}
          </div>
          <div style="font-size:.78rem;color:var(--muted);">${escHtml(meta)}</div>
          ${cambiosHtml}
          ${anuladaHtml}
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <strong style="${v.anulada ? "text-decoration:line-through;opacity:.55;" : ""}">${fmt.format(v.total)}</strong>
          ${!v.anulada ? `
            <button class="btn btn-outline btn-sm" data-change-sale="${escAttr(v.id)}" type="button" title="Cambiar prenda o talle">🔄 Cambiar</button>
            <button class="btn btn-danger btn-sm" data-cancel-sale="${escAttr(v.id)}" type="button" title="Anular venta y devolver stock">↩ Anular</button>
          ` : ""}
        </div>
      </div>`;
    })
    .join("");

  $$("[data-cancel-sale]", cont).forEach((b) =>
    b.addEventListener("click", () => {
      const venta = state.ventas.find((v) => v.id === b.getAttribute("data-cancel-sale"));
      if (venta) openCancelSaleModal(venta);
    })
  );
  $$("[data-change-sale]", cont).forEach((b) =>
    b.addEventListener("click", () => {
      const venta = state.ventas.find((v) => v.id === b.getAttribute("data-change-sale"));
      if (venta) openExchangeModal(venta);
    })
  );
}

/* ---------------- MODAL: ANULAR VENTA ---------------- */
export function openCancelSaleModal(venta) {
  const root = $("#modal-root");
  const itemsList = (venta.items || [])
    .map((i) => `<li><strong>${escHtml(i.productoNombre)}</strong> — Talle ${escHtml(i.talle)} (+${i.cantidad} al stock)</li>`)
    .join("");

  root.innerHTML = `
  <div class="modal-overlay" id="cancel-overlay">
    <div class="modal" style="grid-template-columns:1fr;max-width:480px;">
      <button class="modal-close" id="cancel-close" type="button">✕</button>
      <div class="modal-body" style="padding:28px;">
        <h2>Anular venta</h2>
        <p style="font-size:.88rem;color:var(--muted);margin:0;">
          Al anular esta venta de <strong>${fmt.format(venta.total)}</strong> se reingresan automáticamente al stock:
        </p>
        <ul style="margin:6px 0 10px 18px;font-size:.88rem;padding:0;">${itemsList}</ul>
        ${venta.esFiado ? `<p style="font-size:.84rem;color:#7A5200;background:#FFF6E5;padding:8px 12px;border-radius:10px;margin:0;">También se descontarán ${fmt.format(venta.total)} de la cuenta corriente de ${escHtml(venta.cliente)}.</p>` : ""}
        <div class="field" style="margin-top:8px;">
          <label>Motivo (opcional)</label>
          <input id="cancel-motivo" placeholder="Ej: Devolución, error al cargar talle...">
        </div>
        <div style="display:flex;gap:10px;margin-top:6px;">
          <button class="btn btn-danger btn-block" id="cancel-confirm" type="button">Confirmar anulación</button>
          <button class="btn btn-outline btn-sm" id="cancel-abort" type="button">Volver</button>
        </div>
      </div>
    </div>
  </div>`;

  const close = () => { root.innerHTML = ""; };
  $("#cancel-overlay").addEventListener("click", (e) => { if (e.target.id === "cancel-overlay") close(); });
  $("#cancel-close").addEventListener("click", close);
  $("#cancel-abort").addEventListener("click", close);

  $("#cancel-confirm").addEventListener("click", async () => {
    const btn = $("#cancel-confirm");
    btn.disabled = true;
    btn.textContent = "Anulando…";
    try {
      const res = await callAdminApi("/api/anular-venta", {
        ventaId: venta.id,
        motivo: $("#cancel-motivo").value.trim()
      });
      const idx = state.ventas.findIndex((v) => v.id === venta.id);
      if (idx >= 0) state.ventas[idx] = res.venta;
      if (res.products) state.products = res.products;
      if (res.clientes) state.clientes = res.clientes;
      if (Array.isArray(res.nuevosMovimientos)) state.movimientos.push(...res.nuevosMovimientos);
      close();
      notifyRefresh("sale-cancelled");
      toast(res.advertencia || "Venta anulada y stock restaurado ✓", false, !!res.advertencia);
    } catch (err) {
      btn.disabled = false;
      btn.textContent = "Confirmar anulación";
      toast(err.message || "No se pudo anular la venta", true, true);
    }
  });
}

/* ---------------- MODAL: CAMBIO DE PRENDA (VINCULADO O SUELTO) ---------------- */
export function openExchangeModal(venta = null) {
  const root = $("#modal-root");
  const esVinculado = !!venta;
  const productosConStock = state.products.filter((p) => totalStock(p) > 0);

  const devueltoBlock = esVinculado
    ? `<div class="field">
        <label>Prenda que devuelve el cliente (de esta venta)</label>
        <select id="chg-sale-item">
          ${(venta.items || []).map((it, idx) => `<option value="${idx}">${escHtml(it.productoNombre)} — Talle ${escHtml(it.talle)} (${fmt.format(it.precioUnitario)})</option>`).join("")}
        </select>
      </div>`
    : `<div class="row-2">
        <div class="field">
          <label>Producto que devuelve</label>
          <select id="chg-dev-prod">
            <option value="">Elegí producto…</option>
            ${state.products.map((p) => `<option value="${escAttr(p.id)}">${escHtml(p.nombre)}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label>Talle devuelto</label>
          <input id="chg-dev-talle" list="chg-dev-talles-list" placeholder="Ej: M">
          <datalist id="chg-dev-talles-list"></datalist>
        </div>
      </div>`;

  root.innerHTML = `
  <div class="modal-overlay" id="chg-overlay">
    <div class="modal" style="grid-template-columns:1fr;max-width:560px;">
      <button class="modal-close" id="chg-close" type="button">✕</button>
      <div class="modal-body" style="padding:28px;">
        <h2>🔄 ${esVinculado ? "Registrar cambio sobre venta" : "Registrar cambio de prenda"}</h2>
        <p style="font-size:.84rem;color:var(--muted);margin:-6px 0 4px;">
          Reingresa el stock de la prenda devuelta y descuenta la nueva en un solo paso.
        </p>

        ${devueltoBlock}

        <div class="row-2">
          <div class="field">
            <label>Producto nuevo que lleva</label>
            <select id="chg-ent-prod">
              <option value="">Elegí producto con stock…</option>
              ${productosConStock.map((p) => `<option value="${escAttr(p.id)}">${escHtml(p.nombre)}</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label>Talle nuevo</label>
            <select id="chg-ent-talle"></select>
          </div>
        </div>

        <div class="row-3">
          <div class="field"><label>Cant.</label><input type="number" id="chg-cant" min="1" value="1"></div>
          <div class="field"><label>Precio prenda nueva</label><input type="number" id="chg-ent-precio" min="0"></div>
          <div class="field">
            <label>Pago de diferencia</label>
            <select id="chg-pago">
              <option value="">Sin diferencia / N/A</option>
              <option value="Efectivo">Efectivo</option>
              <option value="Transferencia">Transferencia</option>
              <option value="Débito">Débito</option>
              <option value="Crédito">Crédito</option>
            </select>
          </div>
        </div>

        <div id="chg-diff-box" style="padding:10px 14px;border-radius:10px;background:var(--color-gray-50);font-size:.88rem;font-weight:700;color:var(--navy);">
          Elegí la prenda nueva para ver la diferencia de precio.
        </div>

        <div class="field" style="margin-top:6px;">
          <label>Motivo / nota (opcional)</label>
          <input id="chg-motivo" placeholder="Ej: Cambio de talle M a L">
        </div>

        <div style="display:flex;gap:10px;">
          <button class="btn btn-navy btn-block" id="chg-confirm" type="button">Confirmar cambio</button>
          <button class="btn btn-outline btn-sm" id="chg-abort" type="button">Cancelar</button>
        </div>
      </div>
    </div>
  </div>`;

  const close = () => { root.innerHTML = ""; };
  $("#chg-overlay").addEventListener("click", (e) => { if (e.target.id === "chg-overlay") close(); });
  $("#chg-close").addEventListener("click", close);
  $("#chg-abort").addEventListener("click", close);

  function getDevueltoInfo() {
    if (esVinculado) {
      const idx = Number($("#chg-sale-item").value) || 0;
      const it = venta.items[idx];
      return {
        itemIndex: idx,
        productoId: it.productoId,
        color: it.color || "",
        talle: it.talle,
        precioUnitario: Number(it.precioUnitario) || 0,
        costoUnitario: Number(it.costoUnitario) || 0,
        maxCant: Number(it.cantidad) || 1
      };
    }
    const pid = $("#chg-dev-prod").value;
    const talle = $("#chg-dev-talle").value.trim();
    const p = state.products.find((x) => x.id === pid);
    const tObj = p && getProductTalles(p).find((t) => String(t.talle).toUpperCase() === talle.toUpperCase());
    return {
      itemIndex: -1,
      productoId: pid,
      color: (p && p.color) || "",
      talle,
      precioUnitario: tObj ? Number(tObj.precio) || 0 : 0,
      costoUnitario: (p && Number(p.costo)) || 0,
      maxCant: 99
    };
  }

  function updateDiffBox() {
    const dev = getDevueltoInfo();
    const cant = Math.max(1, Number($("#chg-cant").value) || 1);
    const entPrecio = Number($("#chg-ent-precio").value) || 0;
    const entProd = $("#chg-ent-prod").value;
    const entTalle = $("#chg-ent-talle").value;
    const box = $("#chg-diff-box");
    if (!entProd || !entTalle) {
      box.textContent = "Elegí la prenda nueva para ver la diferencia de precio.";
      return;
    }
    const diff = (entPrecio - dev.precioUnitario) * cant;
    if (diff === 0) {
      box.innerHTML = `Diferencia: <strong>$0</strong> (cambio mano a mano, sin diferencia de plata)`;
    } else if (diff > 0) {
      box.innerHTML = `Diferencia a cobrar al cliente: <strong style="color:#1E9E6A;">+${fmt.format(diff)}</strong>`;
    } else {
      box.innerHTML = `Diferencia a favor del cliente: <strong style="color:#C0392B;">${fmt.format(diff)}</strong>`;
    }
  }

  function populateEntTalles() {
    const p = state.products.find((x) => x.id === $("#chg-ent-prod").value);
    const talles = getProductTalles(p).filter((t) => Number(t.stock) > 0);
    $("#chg-ent-talle").innerHTML = talles
      .map((t) => `<option value="${escAttr(t.talle)}">${escHtml(t.talle)} (stock: ${t.stock})</option>`)
      .join("");
    const first = talles[0];
    $("#chg-ent-precio").value = first ? first.precio : "";
    updateDiffBox();
  }

  $("#chg-ent-prod").addEventListener("change", populateEntTalles);
  $("#chg-ent-talle").addEventListener("change", () => {
    const p = state.products.find((x) => x.id === $("#chg-ent-prod").value);
    const t = getProductTalles(p).find((tt) => tt.talle === $("#chg-ent-talle").value);
    $("#chg-ent-precio").value = t ? t.precio : "";
    updateDiffBox();
  });
  $("#chg-ent-precio").addEventListener("input", updateDiffBox);
  $("#chg-cant").addEventListener("input", updateDiffBox);

  if (esVinculado) {
    const syncSaleItem = () => {
      const dev = getDevueltoInfo();
      $("#chg-cant").max = String(dev.maxCant);
      if (Number($("#chg-cant").value) > dev.maxCant) $("#chg-cant").value = String(dev.maxCant);
      if (productosConStock.some((p) => p.id === dev.productoId)) {
        $("#chg-ent-prod").value = dev.productoId;
        populateEntTalles();
      } else {
        updateDiffBox();
      }
    };
    $("#chg-sale-item").addEventListener("change", syncSaleItem);
    syncSaleItem();
  } else {
    $("#chg-dev-prod").addEventListener("change", () => {
      const p = state.products.find((x) => x.id === $("#chg-dev-prod").value);
      const list = $("#chg-dev-talles-list");
      list.innerHTML = getProductTalles(p).map((t) => `<option value="${escAttr(t.talle)}">`).join("");
      updateDiffBox();
    });
    $("#chg-dev-talle").addEventListener("input", updateDiffBox);
  }

  $("#chg-confirm").addEventListener("click", async () => {
    const dev = getDevueltoInfo();
    const entProdId = $("#chg-ent-prod").value;
    const entTalle = $("#chg-ent-talle").value;
    const cantidad = Math.max(1, Number($("#chg-cant").value) || 1);
    const entPrecio = Number($("#chg-ent-precio").value) || 0;

    if (!dev.productoId || !dev.talle) { toast("Indicá qué producto y talle devuelve el cliente.", true); return; }
    if (!entProdId || !entTalle) { toast("Elegí el producto y talle nuevo.", true); return; }

    const btn = $("#chg-confirm");
    btn.disabled = true;
    btn.textContent = "Guardando cambio…";
    try {
      const res = await callAdminApi("/api/registrar-cambio", {
        ventaId: venta ? venta.id : null,
        itemIndex: esVinculado ? dev.itemIndex : undefined,
        cantidad,
        devuelto: {
          productoId: dev.productoId,
          color: dev.color,
          talle: dev.talle,
          precioUnitario: dev.precioUnitario,
          costoUnitario: dev.costoUnitario
        },
        entregado: {
          productoId: entProdId,
          talle: entTalle,
          precioUnitario: entPrecio
        },
        formaPagoDiferencia: $("#chg-pago").value,
        motivo: $("#chg-motivo").value.trim()
      });

      if (res.products) state.products = res.products;
      if (res.clientes) state.clientes = res.clientes;
      if (res.venta && venta) {
        const idx = state.ventas.findIndex((v) => v.id === venta.id);
        if (idx >= 0) state.ventas[idx] = res.venta;
      }
      if (Array.isArray(res.nuevosMovimientos)) state.movimientos.push(...res.nuevosMovimientos);

      close();
      notifyRefresh("exchange");
      toast("Cambio registrado y stock actualizado ✓");
    } catch (err) {
      btn.disabled = false;
      btn.textContent = "Confirmar cambio";
      toast(err.message || "No se pudo registrar el cambio", true, true);
    }
  });
}

export function initSalesEvents() {
  $("#vp-producto").addEventListener("change", () => {
    const p = state.products.find((x) => x.id === $("#vp-producto").value);
    const talleSel = $("#vp-talle");
    const talles = getProductTalles(p);
    talleSel.innerHTML = talles
      .map(
        (t) =>
          `<option value="${escAttr(t.talle)}" ${Number(t.stock) <= 0 ? "disabled" : ""}>${escHtml(t.talle)} (stock: ${t.stock})</option>`
      )
      .join("");
    const firstAvail = talles.find((t) => Number(t.stock) > 0);
    if (firstAvail) talleSel.value = firstAvail.talle;
    talleSel.dispatchEvent(new Event("change"));
  });

  $("#vp-talle").addEventListener("change", () => {
    const p = state.products.find((x) => x.id === $("#vp-producto").value);
    const t = getProductTalles(p).find((tt) => tt.talle === $("#vp-talle").value);
    $("#vp-precio").value = t ? t.precio : "";
  });

  $("#vp-add").addEventListener("click", () => {
    const p = state.products.find((x) => x.id === $("#vp-producto").value);
    if (!p) { toast("Elegí un producto", true); return; }
    const talle = $("#vp-talle").value;
    const t = getProductTalles(p).find((tt) => tt.talle === talle);
    if (!t) { toast("Elegí un talle disponible", true); return; }
    const cantidad = Number($("#vp-cantidad").value) || 1;
    const yaEnCarrito = state.cart
      .filter((i) => i.productoId === p.id && i.talle === talle)
      .reduce((s, i) => s + i.cantidad, 0);
    if (cantidad + yaEnCarrito > Number(t.stock)) {
      toast(`Solo quedan ${t.stock} unidad(es) de ese talle.`, true);
      return;
    }
    state.cart.push({
      productoId: p.id,
      productoNombre: p.nombre,
      colorNombre: p.color || "",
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
        const t = p && getProductTalles(p).find((tt) => tt.talle === it.talle);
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

  const standaloneChgBtn = $("#vp-cambio-suelto-btn");
  if (standaloneChgBtn) standaloneChgBtn.addEventListener("click", () => openExchangeModal(null));

  const searchSales = $("#ventas-search");
  if (searchSales) {
    searchSales.addEventListener("input", () => {
      salesFilter.q = searchSales.value;
      renderVentasRecientes();
    });
  }
  $$("[data-ventas-estado]").forEach((btn) =>
    btn.addEventListener("click", () => {
      salesFilter.estado = btn.getAttribute("data-ventas-estado");
      $$("[data-ventas-estado]").forEach((b) => b.classList.toggle("active", b === btn));
      renderVentasRecientes();
    })
  );
}
