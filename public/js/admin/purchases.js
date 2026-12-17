import { fmt, escHtml, escAttr, norm, uid, esDelMesActual, esDelDiaActual, formatDate, canonicalTalle } from "../shared/format.js";
import { $, $$, toast } from "../shared/ui.js";
import { getProductTalles } from "../shared/stock.js";
import { state, callAdminApi, notifyRefresh } from "./state.js";

const coUi = { search: "" };

export function populateCompraPicker() {
  const sel = $("#co-producto");
  if (sel) {
    sel.innerHTML =
      `<option value="">Elegí un producto…</option>` +
      state.products.map((p) => `<option value="${escAttr(p.id)}">${escHtml(p.nombre)}</option>`).join("");
  }
  if ($("#co-talle")) $("#co-talle").value = "";
  if ($("#co-talles-list")) $("#co-talles-list").innerHTML = "";
  if ($("#co-costo")) $("#co-costo").value = "";
  renderVisualRestockGrid();
}

function addItemToPurchaseCart(p, talleRaw, cantidad = 1, costoOverride = null) {
  const talle = canonicalTalle(talleRaw);
  if (!p || !talle) return;
  const costoUnitario = costoOverride !== null && costoOverride !== ""
    ? Math.max(0, Number(costoOverride) || 0)
    : (Number(p.costo) || 0);

  const existing = state.cartCompra.find(
    (i) => i.productoId === p.id && canonicalTalle(i.talle).toUpperCase() === talle.toUpperCase()
  );
  if (existing) {
    existing.cantidad += cantidad;
    if (costoOverride !== null && costoOverride !== "") existing.costoUnitario = costoUnitario;
  } else {
    state.cartCompra.push({
      productoId: p.id,
      productoNombre: p.nombre,
      colorNombre: p.color || "",
      talle,
      cantidad,
      costoUnitario
    });
  }
  renderCartCompra();
  renderVisualRestockGrid();
}

export function renderVisualRestockGrid() {
  const grid = $("#co-visual-grid");
  if (!grid) return;

  const q = norm(coUi.search.trim());
  const list = state.products.filter((p) => {
    if (!q) return true;
    const hay = norm(`${p.nombre} ${p.modeloBase || ""} ${p.color || ""} ${p.tela || ""} ${p.categoria || ""} ${p.sku || ""}`);
    return q.split(/\s+/).every((w) => hay.includes(w));
  });

  const shown = q ? list.slice(0, 24) : list.slice(0, 12);
  if (!shown.length) {
    grid.innerHTML = `<p style="color:var(--muted);font-size:.85rem;">No hay productos que coincidan con "${escHtml(coUi.search.trim())}".</p>`;
    return;
  }

  grid.innerHTML = shown.map((p) => {
    const img = (p.imagenes || [])[0];
    const talles = getProductTalles(p);
    const chips = talles.map((t) => {
      const inCart = state.cartCompra.find(
        (i) => i.productoId === p.id && canonicalTalle(i.talle).toUpperCase() === canonicalTalle(t.talle).toUpperCase()
      );
      return `
        <button class="qsize-btn ${inCart ? "selected" : ""}" data-co-quick="${escAttr(p.id)}" data-co-size="${escAttr(t.talle)}" type="button" title="Sumar +1 al ingreso">
          <span>${escHtml(t.talle)}</span>
          <span class="qs-st">(${t.stock})</span>
          ${inCart ? `<span class="qs-sel">+${inCart.cantidad}</span>` : ""}
        </button>`;
    }).join("");

    return `
      <div class="quick-card">
        <div class="quick-thumb" style="width:56px;height:70px;">
          ${img ? `<img src="${escAttr(img)}" loading="lazy" alt="">` : "Sin foto"}
        </div>
        <div class="quick-body">
          <div class="quick-title">${escHtml(p.nombre)}</div>
          <div class="quick-meta">
            <span>Costo: <strong>${p.costo ? fmt.format(p.costo) : "$0"}</strong></span>
            ${p.tela ? `<span>· ${escHtml(p.tela)}</span>` : ""}
          </div>
          <div class="quick-sizes">
            ${chips}
            <button class="qsize-btn" data-co-newsize="${escAttr(p.id)}" type="button" style="border-style:dashed;">+ Talle</button>
          </div>
        </div>
      </div>`;
  }).join("") + (!q && list.length > 12 ? `<p style="grid-column:1/-1;font-size:.8rem;color:var(--muted);margin:4px 0 0;">Mostrando 12 de ${list.length} modelos — usá el buscador de arriba para filtrar al instante.</p>` : "");

  $$("[data-co-quick]", grid).forEach((b) =>
    b.addEventListener("click", () => {
      const p = state.products.find((x) => x.id === b.getAttribute("data-co-quick"));
      addItemToPurchaseCart(p, b.getAttribute("data-co-size"), 1);
    })
  );

  $$("[data-co-newsize]", grid).forEach((b) =>
    b.addEventListener("click", () => {
      const p = state.products.find((x) => x.id === b.getAttribute("data-co-newsize"));
      if (!p) return;
      const sz = prompt(`¿Qué talle nuevo ingresó para "${p.nombre}"? (ej: M, L, 2XL, 3XL)`);
      if (!sz || !sz.trim()) return;
      addItemToPurchaseCart(p, sz.trim(), 1);
    })
  );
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
      <td>${escHtml(i.productoNombre)}</td>
      <td>${escHtml(i.talle)}</td>
      <td>
        <input type="number" min="1" value="${i.cantidad}" data-cocart-qty="${idx}" style="width:64px;padding:4px 6px;border-radius:6px;border:1px solid var(--color-gray-200);">
      </td>
      <td>
        <input type="number" min="0" value="${i.costoUnitario}" data-cocart-cost="${idx}" style="width:94px;padding:4px 6px;border-radius:6px;border:1px solid var(--color-gray-200);">
      </td>
      <td>${fmt.format(i.costoUnitario * i.cantidad)}</td>
      <td><button class="btn btn-danger btn-sm" data-rmcocart="${idx}" type="button">✕</button></td>
    </tr>`
    )
    .join("");

  $$("[data-rmcocart]").forEach((b) =>
    b.addEventListener("click", () => {
      state.cartCompra.splice(+b.getAttribute("data-rmcocart"), 1);
      renderCartCompra();
      renderVisualRestockGrid();
    })
  );
  $$("[data-cocart-qty]").forEach((inp) =>
    inp.addEventListener("change", () => {
      const idx = +inp.getAttribute("data-cocart-qty");
      state.cartCompra[idx].cantidad = Math.max(1, Number(inp.value) || 1);
      renderCartCompra();
      renderVisualRestockGrid();
    })
  );
  $$("[data-cocart-cost]").forEach((inp) =>
    inp.addEventListener("change", () => {
      const idx = +inp.getAttribute("data-cocart-cost");
      state.cartCompra[idx].costoUnitario = Math.max(0, Number(inp.value) || 0);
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
        <span>${escHtml(formatDate(c.fecha))} — ${escHtml(c.proveedorNombre)} — ${(c.items || []).map((i) => `${escHtml(i.productoNombre)} (${escHtml(i.talle)}) x${i.cantidad}`).join(", ")}</span>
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
  const visualSearch = $("#co-visual-search");
  if (visualSearch) {
    visualSearch.addEventListener("input", () => {
      coUi.search = visualSearch.value;
      renderVisualRestockGrid();
    });
  }

  $("#co-producto").addEventListener("change", () => {
    const p = state.products.find((x) => x.id === $("#co-producto").value);
    const talles = getProductTalles(p);
    $("#co-talles-list").innerHTML = talles
      .map((t) => `<option value="${escAttr(t.talle)}">Stock actual: ${t.stock}</option>`)
      .join("");
    $("#co-talle").value = talles[0] ? talles[0].talle : "";
    $("#co-costo").value = p && p.costo ? p.costo : "";
  });

  $("#co-add").addEventListener("click", () => {
    const p = state.products.find((x) => x.id === $("#co-producto").value);
    if (!p) { toast("Elegí un producto", true); return; }
    const talle = $("#co-talle").value.trim();
    if (!talle) { toast("Indicá el talle", true); return; }
    const cantidad = Number($("#co-cantidad").value) || 1;
    const costoUnitario = Number($("#co-costo").value) || 0;
    addItemToPurchaseCart(p, talle, cantidad, costoUnitario);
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
        if (p) {
          let t = getProductTalles(p).find((tt) => canonicalTalle(tt.talle).toUpperCase() === canonicalTalle(it.talle).toUpperCase());
          if (!t) {
            const precioRef = (p.talles && p.talles[0] && p.talles[0].precio) || 0;
            t = { talle: canonicalTalle(it.talle), stock: 0, precio: precioRef, precioAnterior: 0 };
            p.talles.push(t);
          }
          t.stock += it.cantidad;
          p.costo = it.costoUnitario;
        }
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
