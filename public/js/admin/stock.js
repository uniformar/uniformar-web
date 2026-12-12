import { escHtml, escAttr, norm, formatDateTime } from "../shared/format.js";
import { $, $$, toast } from "../shared/ui.js";
import { getProductTalles, totalStock } from "../shared/stock.js";
import { state, callAdminApi, notifyRefresh } from "./state.js";
import { movLabel } from "./dashboard.js";

const stockUi = {
  search: "",
  estado: "todos", // todos | constock | bajo | sinstock
  movTipo: "TODOS"
};

const busyKeys = new Set();

export function populateAjustePicker() {
  renderVisualStock();
}

async function applyQuickStockChange(productoId, talle, { delta = null, nuevoStock = null, motivo = "" }) {
  const key = `${productoId}::${talle}`;
  if (busyKeys.has(key)) return;
  busyKeys.add(key);
  try {
    const payload = { productoId, talle, motivo: motivo || "Ajuste rápido de stock" };
    if (nuevoStock !== null && nuevoStock !== undefined) payload.nuevoStock = Number(nuevoStock);
    else payload.delta = Number(delta);

    const res = await callAdminApi("/api/ajustar-stock", payload);
    const p = state.products.find((x) => x.id === productoId);
    const t = p && getProductTalles(p).find((tt) => String(tt.talle).toUpperCase() === String(talle).toUpperCase());
    if (t) t.stock = Number(res.stock);
    if (res.movimiento) state.movimientos.push(res.movimiento);

    notifyRefresh("stock");
    toast(`${p ? p.nombre : "Stock"} (${talle}) → ${res.stock} ✓`);
  } catch (err) {
    toast(err.message || "No se pudo ajustar el stock", true, true);
  } finally {
    busyKeys.delete(key);
  }
}

function openExactStockModal(prod, talleObj) {
  const root = $("#modal-root");
  root.innerHTML = `
  <div class="modal-overlay" id="st-overlay">
    <div class="modal" style="grid-template-columns:1fr;max-width:440px;">
      <button class="modal-close" id="st-close" type="button">✕</button>
      <div class="modal-body" style="padding:26px;">
        <h2>Ajustar stock</h2>
        <p style="font-size:.88rem;color:var(--muted);margin:0;">
          <strong>${escHtml(prod.nombre)}</strong> · Talle <strong>${escHtml(talleObj.talle)}</strong> (actual: ${talleObj.stock})
        </p>
        <div class="field" style="margin-top:8px;">
          <label>Nuevo stock exacto</label>
          <input type="number" id="st-exact-val" min="0" value="${escAttr(talleObj.stock)}">
        </div>
        <div class="field">
          <label>Motivo</label>
          <input id="st-exact-motivo" list="st-motivos-list" placeholder="Ej: Conteo físico, reposición, prenda fallada...">
          <datalist id="st-motivos-list">
            <option value="Conteo físico">
            <option value="Reposición de proveedor">
            <option value="Prenda fallada / baja">
            <option value="Corrección de error">
          </datalist>
        </div>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-navy btn-block" id="st-exact-save" type="button">Guardar stock</button>
          <button class="btn btn-outline btn-sm" id="st-exact-cancel" type="button">Cancelar</button>
        </div>
      </div>
    </div>
  </div>`;

  const close = () => { root.innerHTML = ""; };
  $("#st-overlay").addEventListener("click", (e) => { if (e.target.id === "st-overlay") close(); });
  $("#st-close").addEventListener("click", close);
  $("#st-exact-cancel").addEventListener("click", close);
  const inp = $("#st-exact-val");
  inp.focus();
  inp.select();

  $("#st-exact-save").addEventListener("click", async () => {
    const val = $("#st-exact-val").value;
    if (val === "" || Number(val) < 0) { toast("Ingresá un stock válido (0 o mayor).", true); return; }
    const btn = $("#st-exact-save");
    btn.disabled = true;
    btn.textContent = "Guardando…";
    await applyQuickStockChange(prod.id, talleObj.talle, {
      nuevoStock: Number(val),
      motivo: $("#st-exact-motivo").value.trim() || "Ajuste manual"
    });
    close();
  });
}

export function renderVisualStock() {
  const cont = $("#stock-visual-list");
  if (!cont) return;

  const umbral = Number(state.config.stockBajoUmbral) || 3;
  const q = norm(stockUi.search.trim());

  const list = state.products.filter((p) => {
    const talles = getProductTalles(p);
    const total = totalStock(p);
    const hasLow = talles.some((t) => Number(t.stock) > 0 && Number(t.stock) <= umbral);
    const hasZero = talles.some((t) => Number(t.stock) <= 0);

    if (stockUi.estado === "constock" && total <= 0) return false;
    if (stockUi.estado === "bajo" && !hasLow) return false;
    if (stockUi.estado === "sinstock" && !(total === 0 || hasZero)) return false;

    if (q) {
      const hay = norm(`${p.nombre} ${p.modeloBase || ""} ${p.color || ""} ${p.tela || ""} ${p.categoria || ""} ${p.sku || ""}`);
      if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return true;
  });

  const countEl = $("#stock-visual-count");
  if (countEl) countEl.textContent = `${list.length} producto(s)`;

  if (!list.length) {
    cont.innerHTML = `<p style="color:var(--muted);padding:10px 0;">No hay productos que coincidan con este filtro.</p>`;
    return;
  }

  cont.innerHTML = list.map((p) => {
    const img = (p.imagenes || [])[0];
    const talles = getProductTalles(p);
    const steppers = talles.map((t) => {
      const st = Number(t.stock) || 0;
      const cls = st === 0 ? "zero" : (st <= umbral ? "low" : "");
      return `
        <div class="stock-stepper ${cls}">
          <span class="st-size">${escHtml(t.talle)}</span>
          <button class="st-btn" data-st-dec="${escAttr(p.id)}" data-st-size="${escAttr(t.talle)}" type="button" ${st <= 0 ? "disabled" : ""} aria-label="Restar 1">−</button>
          <button class="st-num" data-st-edit="${escAttr(p.id)}" data-st-size="${escAttr(t.talle)}" type="button" title="Tocá para escribir número exacto y motivo">${st}</button>
          <button class="st-btn" data-st-inc="${escAttr(p.id)}" data-st-size="${escAttr(t.talle)}" type="button" aria-label="Sumar 1">+</button>
        </div>`;
    }).join("");

    return `
      <div class="stock-card">
        <div class="quick-thumb" style="width:54px;height:68px;">
          ${img ? `<img src="${escAttr(img)}" loading="lazy" alt="">` : "Sin foto"}
        </div>
        <div style="flex:1;min-width:0;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <strong style="font-size:.92rem;">${escHtml(p.nombre)}</strong>
            <span style="font-size:.78rem;color:var(--muted);">Total: <strong>${totalStock(p)}</strong></span>
          </div>
          <div class="stock-card-sizes">${steppers || '<span style="font-size:.8rem;color:var(--muted);">Sin talles cargados</span>'}</div>
        </div>
      </div>`;
  }).join("");

  $$("[data-st-dec]", cont).forEach((b) =>
    b.addEventListener("click", () => {
      applyQuickStockChange(b.getAttribute("data-st-dec"), b.getAttribute("data-st-size"), {
        delta: -1,
        motivo: "Ajuste rápido (−1)"
      });
    })
  );
  $$("[data-st-inc]", cont).forEach((b) =>
    b.addEventListener("click", () => {
      applyQuickStockChange(b.getAttribute("data-st-inc"), b.getAttribute("data-st-size"), {
        delta: 1,
        motivo: "Ajuste rápido (+1)"
      });
    })
  );
  $$("[data-st-edit]", cont).forEach((b) =>
    b.addEventListener("click", () => {
      const p = state.products.find((x) => x.id === b.getAttribute("data-st-edit"));
      const t = p && getProductTalles(p).find((tt) => tt.talle === b.getAttribute("data-st-size"));
      if (p && t) openExactStockModal(p, t);
    })
  );
}

export function renderMovimientos() {
  const cont = $("#mov-container");
  if (!cont) return;

  const filtrados = [...state.movimientos]
    .filter((m) => {
      if (stockUi.movTipo === "TODOS") return true;
      if (stockUi.movTipo === "CAMBIOS") return m.tipo === "CAMBIO_ENTRADA" || m.tipo === "CAMBIO_SALIDA";
      if (stockUi.movTipo === "AJUSTES") return m.tipo === "AJUSTE_POSITIVO" || m.tipo === "AJUSTE_NEGATIVO";
      return m.tipo === stockUi.movTipo;
    })
    .sort((a, b) => new Date(b.fecha) - new Date(a.fecha))
    .slice(0, 100);

  if (!filtrados.length) {
    cont.innerHTML = `<p style="color:var(--muted);">No hay movimientos registrados para este filtro.</p>`;
    return;
  }
  cont.innerHTML = `<div style="overflow-x:auto;"><table class="mov-table">
    <thead><tr><th>Fecha</th><th>Tipo</th><th>Producto</th><th>Talle</th><th>Cant.</th><th>Motivo</th></tr></thead>
    <tbody>${filtrados
      .map(
        (m) => `
      <tr>
        <td>${escHtml(formatDateTime(m.fecha))}</td>
        <td><span class="mov-tipo ${escHtml(m.tipo)}">${escHtml(movLabel(m.tipo))}</span></td>
        <td>${escHtml(m.productoNombre || "")}</td><td>${escHtml(m.talle || "")}</td>
        <td><strong>${m.cantidad > 0 ? "+" : ""}${m.cantidad}</strong></td><td>${escHtml(m.motivo || "")}</td>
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
  const searchEl = $("#stock-search");
  if (searchEl) {
    searchEl.addEventListener("input", () => {
      stockUi.search = searchEl.value;
      renderVisualStock();
    });
  }

  $$("[data-stock-estado]").forEach((btn) =>
    btn.addEventListener("click", () => {
      stockUi.estado = btn.getAttribute("data-stock-estado");
      $$("[data-stock-estado]").forEach((b) => b.classList.toggle("active", b === btn));
      renderVisualStock();
    })
  );

  $$("[data-mov-tipo]").forEach((btn) =>
    btn.addEventListener("click", () => {
      stockUi.movTipo = btn.getAttribute("data-mov-tipo");
      $$("[data-mov-tipo]").forEach((b) => b.classList.toggle("active", b === btn));
      renderMovimientos();
    })
  );

  $("#restock-threshold").addEventListener("change", () =>
    renderRestockTable(Number($("#restock-threshold").value) || 0)
  );
}
