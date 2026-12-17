import { fmt, escHtml, escAttr, norm, sortTalles, formatDateTime, esDelDiaActual } from "../shared/format.js";
import { $, $$, toast } from "../shared/ui.js";
import { getProductTalles, totalStock, availableTalles, priceRange } from "../shared/stock.js";
import { state, callAdminApi, notifyRefresh } from "./state.js";
import { openCancelSaleModal, openExchangeModal } from "./sales.js";

const PAYMENT_OPTIONS = ["Transferencia", "Efectivo", "Débito", "Crédito", "Fiado"];
const LAST_PAY_KEY = "uniformar_last_pay";
const WA_MODE_KEY = "uniformar_wa_copy_msg";

const qd = {
  search: "",
  talleFilter: "",
  ticket: [], // [{ productoId, productoNombre, colorNombre, talle, cantidad, precioUnitario, maxStock }]
  formaPago: localStorage.getItem(LAST_PAY_KEY) || "Transferencia",
  showDetails: false,
  cliente: "",
  notas: "",
  copyWithMessage: localStorage.getItem(WA_MODE_KEY) !== "0"
};

function getStoreBaseUrl() {
  return location.origin + "/";
}

function buildSizeUrl(talle) {
  const base = getStoreBaseUrl();
  return talle ? `${base}?talle=${encodeURIComponent(talle)}` : base;
}

async function copyText(text, successMsg) {
  try {
    await navigator.clipboard.writeText(text);
    toast(successMsg);
  } catch (e) {
    // Fallback si el navegador bloquea clipboard API
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      toast(successMsg);
    } catch (err) {
      toast("No se pudo copiar automáticamente. Link: " + text, true, true);
    }
    ta.remove();
  }
}

/* ---------------- 1. LINKS RÁPIDOS POR TALLE PARA WHATSAPP ---------------- */
function renderWaLinks() {
  const cont = $("#qd-wa-links");
  if (!cont) return;

  const productosConStock = state.products.filter((p) => p.activo !== false && totalStock(p) > 0);
  const countByTalle = new Map();
  productosConStock.forEach((p) => {
    availableTalles(p).forEach((t) => {
      countByTalle.set(t, (countByTalle.get(t) || 0) + 1);
    });
  });

  const tallesOrdenados = sortTalles([...countByTalle.keys()]);
  if (!tallesOrdenados.length) {
    cont.innerHTML = `<p style="font-size:.84rem;color:var(--muted);margin:0;">No hay productos con stock disponible todavía.</p>`;
    return;
  }

  cont.innerHTML = `
    <div class="wa-links-bar">
      <button class="wa-size-chip" data-copy-talle="" type="button" title="Copiar catálogo general">
        📋 Catálogo completo <span class="cnt">${productosConStock.length}</span>
      </button>
      ${tallesOrdenados.map((t) => `
        <button class="wa-size-chip" data-copy-talle="${escAttr(t)}" type="button" title="Copiar link de talle ${escAttr(t)}">
          🔗 Talle ${escHtml(t)} <span class="cnt">${countByTalle.get(t)}</span>
        </button>`).join("")}
    </div>
    <label style="display:inline-flex;align-items:center;gap:7px;font-size:.79rem;color:var(--muted);margin-top:10px;cursor:pointer;">
      <input type="checkbox" id="qd-wa-msg-toggle" ${qd.copyWithMessage ? "checked" : ""}>
      Incluir mensaje de saludo listo para pegar en WhatsApp
    </label>`;

  const toggle = $("#qd-wa-msg-toggle", cont);
  if (toggle) {
    toggle.addEventListener("change", () => {
      qd.copyWithMessage = toggle.checked;
      localStorage.setItem(WA_MODE_KEY, qd.copyWithMessage ? "1" : "0");
    });
  }

  $$("[data-copy-talle]", cont).forEach((btn) =>
    btn.addEventListener("click", () => {
      const t = btn.getAttribute("data-copy-talle");
      const url = buildSizeUrl(t);
      const cnt = t ? countByTalle.get(t) : productosConStock.length;
      const payload = qd.copyWithMessage
        ? (t
          ? `¡Hola! Acá podés ver todos los ambos disponibles en talle ${t} con fotos y precios actualizados:\n${url}`
          : `¡Hola! Acá podés ver nuestro catálogo online con fotos, talles disponibles y precios actualizados:\n${url}`)
        : url;
      copyText(payload, t ? `Copiado link Talle ${t} (${cnt} modelos) ✓` : `Copiado catálogo completo (${cnt} modelos) ✓`);
    })
  );
}

/* ---------------- 2. FILTROS Y GRILLA VISUAL DE VENTA RÁPIDA ---------------- */
function renderTalleFilterPills() {
  const cont = $("#qd-talle-pills");
  if (!cont) return;

  const productosConStock = state.products.filter((p) => totalStock(p) > 0);
  const countByTalle = new Map();
  productosConStock.forEach((p) => {
    availableTalles(p).forEach((t) => {
      countByTalle.set(t, (countByTalle.get(t) || 0) + 1);
    });
  });

  const talles = sortTalles([...countByTalle.keys()]);
  cont.innerHTML = `
    <button class="pill-btn ${qd.talleFilter === "" ? "active" : ""}" data-qd-talle="" type="button">
      Todos <span class="pill-cnt">${productosConStock.length}</span>
    </button>
    ${talles.map((t) => `
      <button class="pill-btn ${qd.talleFilter === t ? "active" : ""}" data-qd-talle="${escAttr(t)}" type="button">
        ${escHtml(t)} <span class="pill-cnt">${countByTalle.get(t)}</span>
      </button>`).join("")}`;

  $$("[data-qd-talle]", cont).forEach((btn) =>
    btn.addEventListener("click", () => {
      qd.talleFilter = btn.getAttribute("data-qd-talle");
      renderTalleFilterPills();
      renderQuickGrid();
    })
  );
}

function getTicketQty(productoId, talle) {
  const found = qd.ticket.find(
    (i) => i.productoId === productoId && String(i.talle).toUpperCase() === String(talle).toUpperCase()
  );
  return found ? found.cantidad : 0;
}

function addVariantToTicket(productoId, talleStr) {
  const p = state.products.find((x) => x.id === productoId);
  if (!p) return;
  const tObj = getProductTalles(p).find((t) => String(t.talle).toUpperCase() === String(talleStr).toUpperCase());
  if (!tObj || Number(tObj.stock) <= 0) {
    toast("No queda stock de ese talle.", true);
    return;
  }

  const existing = qd.ticket.find(
    (i) => i.productoId === p.id && String(i.talle).toUpperCase() === String(tObj.talle).toUpperCase()
  );
  if (existing) {
    if (existing.cantidad + 1 > Number(tObj.stock)) {
      toast(`Ya cargaste las ${tObj.stock} unidad(es) disponibles de ${p.nombre} (${tObj.talle}).`, true);
      return;
    }
    existing.cantidad += 1;
  } else {
    qd.ticket.push({
      productoId: p.id,
      productoNombre: p.nombre,
      colorNombre: p.color || "",
      talle: tObj.talle,
      cantidad: 1,
      precioUnitario: Number(tObj.precio) || 0,
      maxStock: Number(tObj.stock) || 0
    });
  }
  renderQuickGrid();
  renderQuickDock();
}

function renderQuickGrid() {
  const grid = $("#qd-grid");
  if (!grid) return;

  const q = norm(qd.search.trim());
  const list = state.products.filter((p) => {
    if (totalStock(p) <= 0) return false;
    if (qd.talleFilter) {
      const ok = getProductTalles(p).some(
        (t) => String(t.talle).toUpperCase() === qd.talleFilter.toUpperCase() && Number(t.stock) > 0
      );
      if (!ok) return false;
    }
    if (q) {
      const hay = norm(`${p.nombre} ${p.modeloBase || ""} ${p.color || ""} ${p.colorGrupo || ""} ${p.tela || ""} ${p.categoria || ""} ${p.sku || ""}`);
      if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return true;
  });

  const countTag = $("#qd-result-count");
  if (countTag) countTag.textContent = `${list.length} con stock`;

  if (!list.length) {
    grid.innerHTML = `<p style="color:var(--muted);padding:14px 0;">No hay productos con stock para ese filtro.</p>`;
    return;
  }

  grid.innerHTML = list.map((p) => {
    const img = (p.imagenes || [])[0];
    const tallesDisponibles = getProductTalles(p).filter((t) => Number(t.stock) > 0);
    const hasSelected = qd.ticket.some((i) => i.productoId === p.id);

    const chipsHtml = tallesDisponibles.map((t) => {
      const qtySel = getTicketQty(p.id, t.talle);
      const disabled = qtySel >= Number(t.stock);
      return `
        <button class="qsize-btn ${qtySel > 0 ? "selected" : ""}" data-qd-pick="${escAttr(p.id)}" data-qd-size="${escAttr(t.talle)}" type="button" ${disabled ? "disabled" : ""}>
          <span>${escHtml(t.talle)}</span>
          <span class="qs-st">· ${t.stock}</span>
          ${qtySel > 0 ? `<span class="qs-sel">✓${qtySel}</span>` : ""}
        </button>`;
    }).join("");

    return `
    <div class="quick-card ${hasSelected ? "has-selected" : ""}">
      <div class="quick-thumb">
        ${img ? `<img src="${escAttr(img)}" loading="lazy" alt="${escAttr(p.nombre)}">` : "Sin foto"}
      </div>
      <div class="quick-body">
        <div class="quick-title-row">
          <div class="quick-title">${escHtml(p.nombre)}</div>
          <button class="qd-share-btn" data-qd-share="${escAttr(p.id)}" type="button" title="Copiar link y detalle para WhatsApp" aria-label="Compartir producto">🔗</button>
        </div>
        <div class="quick-meta">
          ${p.color ? `<span class="swatch-dot" style="background:${escAttr(p.colorHex || "#05396C")}"></span>` : ""}
          <span class="quick-price">${escHtml(priceRange(p, true))}</span>
          ${p.tela ? `<span>· ${escHtml(p.tela)}</span>` : ""}
          ${p.activo === false ? '<span class="tag-off">Oculto</span>' : ""}
        </div>
        <div class="quick-sizes">${chipsHtml}</div>
      </div>
    </div>`;
  }).join("");

  $$("[data-qd-pick]", grid).forEach((btn) =>
    btn.addEventListener("click", () => {
      addVariantToTicket(btn.getAttribute("data-qd-pick"), btn.getAttribute("data-qd-size"));
    })
  );

  $$("[data-qd-share]", grid).forEach((btn) =>
    btn.addEventListener("click", () => {
      const p = state.products.find((x) => x.id === btn.getAttribute("data-qd-share"));
      if (!p) return;
      const avail = availableTalles(p);
      const url = `${getStoreBaseUrl()}?p=${encodeURIComponent(p.id)}`;
      const priceTxt = priceRange(p, true);
      const msg = `*${p.nombre}* — ${priceTxt}\nTalles disponibles: ${avail.join(", ")}\n${url}`;
      copyText(msg, `Copiado link de ${p.nombre} ✓`);
    })
  );
}

/* ---------------- 3. TICKET FLOTANTE DE CONFIRMACIÓN EN 1 TOQUE ---------------- */
function renderQuickDock() {
  const dock = $("#qd-dock");
  if (!dock) return;

  if (!qd.ticket.length) {
    dock.classList.add("hidden");
    dock.innerHTML = "";
    return;
  }

  const total = qd.ticket.reduce((s, i) => s + i.precioUnitario * i.cantidad, 0);
  const totalPrendas = qd.ticket.reduce((s, i) => s + i.cantidad, 0);
  const esFiado = qd.formaPago === "Fiado";
  const showMeta = qd.showDetails || esFiado;

  dock.classList.remove("hidden");
  dock.innerHTML = `
  <div class="quick-dock-inner">
    <div class="quick-dock-items">
      ${qd.ticket.map((i, idx) => `
        <div class="qd-item">
          <span class="qd-item-name">${escHtml(i.productoNombre)} · <strong>Talle ${escHtml(i.talle)}</strong></span>
          <div class="qd-qty-ctrl">
            <button class="qd-mini-btn" data-qd-dec="${idx}" type="button">−</button>
            <strong>${i.cantidad}</strong>
            <button class="qd-mini-btn" data-qd-inc="${idx}" type="button">+</button>
          </div>
          <input class="qd-price-input" type="number" min="0" data-qd-price="${idx}" value="${escAttr(i.precioUnitario)}" title="Precio unitario">
          <button class="qd-mini-btn" data-qd-rm="${idx}" type="button" style="color:#C0392B;">✕</button>
        </div>`).join("")}
    </div>

    ${showMeta ? `
      <div class="row-2" style="gap:8px;">
        <input id="qd-cliente" list="clientes-list" value="${escAttr(qd.cliente)}" placeholder="${esFiado ? "Nombre del cliente (obligatorio para fiado)" : "Cliente (opcional)"}" style="padding:8px 10px;border-radius:10px;border:1.5px solid ${esFiado ? "#E08A3C" : "var(--color-gray-200)"};font-size:.86rem;">
        <input id="qd-notas" value="${escAttr(qd.notas)}" placeholder="Nota opcional (ej: descuento, envío...)" style="padding:8px 10px;border-radius:10px;border:1.5px solid var(--color-gray-200);font-size:.86rem;">
      </div>` : ""}

    <div class="quick-dock-footer">
      <div class="pay-pills">
        ${PAYMENT_OPTIONS.map((p) => `
          <button class="pay-pill ${p === "Fiado" ? "fiado" : ""} ${qd.formaPago === p ? "active" : ""}" data-qd-pay="${escAttr(p)}" type="button">${escHtml(p)}</button>`).join("")}
        ${!esFiado ? `<button class="pay-pill" id="qd-toggle-meta" type="button" style="border-style:dashed;">${qd.showDetails ? "− Ocultar nota" : "+ Cliente / Nota"}</button>` : ""}
      </div>

      <div style="display:flex;gap:8px;align-items:center;margin-left:auto;">
        <button class="btn btn-outline btn-sm" id="qd-clear" type="button">Limpiar</button>
        <button class="btn btn-primary btn-sm" id="qd-confirm" type="button" style="padding:11px 20px;font-size:.94rem;">
          ✓ Vender (${totalPrendas}) · ${fmt.format(total)}
        </button>
      </div>
    </div>
  </div>`;

  $$("[data-qd-inc]", dock).forEach((b) =>
    b.addEventListener("click", () => {
      const idx = +b.getAttribute("data-qd-inc");
      const item = qd.ticket[idx];
      if (item.cantidad + 1 > item.maxStock) {
        toast(`Solo quedan ${item.maxStock} unidad(es) en stock.`, true);
        return;
      }
      item.cantidad += 1;
      renderQuickGrid();
      renderQuickDock();
    })
  );

  $$("[data-qd-dec]", dock).forEach((b) =>
    b.addEventListener("click", () => {
      const idx = +b.getAttribute("data-qd-dec");
      qd.ticket[idx].cantidad -= 1;
      if (qd.ticket[idx].cantidad <= 0) qd.ticket.splice(idx, 1);
      renderQuickGrid();
      renderQuickDock();
    })
  );

  $$("[data-qd-rm]", dock).forEach((b) =>
    b.addEventListener("click", () => {
      qd.ticket.splice(+b.getAttribute("data-qd-rm"), 1);
      renderQuickGrid();
      renderQuickDock();
    })
  );

  $$("[data-qd-price]", dock).forEach((inp) =>
    inp.addEventListener("input", () => {
      const idx = +inp.getAttribute("data-qd-price");
      qd.ticket[idx].precioUnitario = Math.max(0, Number(inp.value) || 0);
      const totalNow = qd.ticket.reduce((s, i) => s + i.precioUnitario * i.cantidad, 0);
      const cntNow = qd.ticket.reduce((s, i) => s + i.cantidad, 0);
      const confirmBtn = $("#qd-confirm", dock);
      if (confirmBtn) confirmBtn.textContent = `✓ Vender (${cntNow}) · ${fmt.format(totalNow)}`;
    })
  );

  $$("[data-qd-pay]", dock).forEach((b) =>
    b.addEventListener("click", () => {
      qd.formaPago = b.getAttribute("data-qd-pay");
      if (qd.formaPago !== "Fiado") localStorage.setItem(LAST_PAY_KEY, qd.formaPago);
      renderQuickDock();
    })
  );

  const toggleMeta = $("#qd-toggle-meta", dock);
  if (toggleMeta) {
    toggleMeta.addEventListener("click", () => {
      qd.showDetails = !qd.showDetails;
      renderQuickDock();
    });
  }

  const cliInp = $("#qd-cliente", dock);
  if (cliInp) cliInp.addEventListener("input", () => { qd.cliente = cliInp.value; });
  const notasInp = $("#qd-notas", dock);
  if (notasInp) notasInp.addEventListener("input", () => { qd.notas = notasInp.value; });

  $("#qd-clear", dock).addEventListener("click", () => {
    qd.ticket = [];
    qd.cliente = "";
    qd.notas = "";
    qd.showDetails = false;
    renderQuickGrid();
    renderQuickDock();
  });

  $("#qd-confirm", dock).addEventListener("click", confirmQuickSale);
}

async function confirmQuickSale() {
  if (!qd.ticket.length) return;
  const esFiado = qd.formaPago === "Fiado";
  if (esFiado && !qd.cliente.trim()) {
    toast("Para marcar como fiado, escribí el nombre del cliente.", true);
    const cli = $("#qd-cliente");
    if (cli) cli.focus();
    return;
  }

  const btn = $("#qd-confirm");
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Registrando…";
  }

  try {
    const data = await callAdminApi("/api/registrar-venta", {
      items: qd.ticket.map((i) => ({
        productoId: i.productoId,
        productoNombre: i.productoNombre,
        colorNombre: i.colorNombre,
        talle: i.talle,
        cantidad: i.cantidad,
        precioUnitario: i.precioUnitario
      })),
      clienteNombre: qd.cliente.trim(),
      formaPago: esFiado ? "Cuenta corriente" : qd.formaPago,
      notas: qd.notas.trim(),
      esFiado
    });

    state.ventas.push(data.venta);
    if (data.clientes) state.clientes = data.clientes;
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
        motivo: "Venta rápida",
        fecha: data.venta.fecha
      });
    });

    qd.ticket = [];
    qd.cliente = "";
    qd.notas = "";
    qd.showDetails = false;
    notifyRefresh("quick-sale");
    toast(`Venta registrada: ${fmt.format(data.venta.total)} ✓`);
  } catch (err) {
    toast(err.message || "No se pudo registrar la venta", true, true);
    renderQuickDock();
  }
}

/* ---------------- 4. ÚLTIMAS VENTAS (CON ANULAR Y CAMBIAR A MANO) ---------------- */
function renderQuickRecentSales() {
  const cont = $("#qd-recent-sales");
  if (!cont) return;

  const ventasHoy = state.ventas.filter((v) => !v.anulada && esDelDiaActual(v.fecha));
  const totalHoy = ventasHoy.reduce((s, v) => s + (v.total || 0), 0);
  const badge = $("#qd-today-summary");
  if (badge) {
    badge.textContent = ventasHoy.length
      ? `Hoy: ${ventasHoy.length} venta${ventasHoy.length === 1 ? "" : "s"} · ${fmt.format(totalHoy)}`
      : "Sin ventas hoy";
  }

  const recientes = [...state.ventas].sort((a, b) => new Date(b.fecha) - new Date(a.fecha)).slice(0, 8);
  if (!recientes.length) {
    cont.innerHTML = `<p style="color:var(--muted);font-size:.86rem;margin:0;">Todavía no registraste ventas.</p>`;
    return;
  }

  cont.innerHTML = recientes.map((v) => {
    const itemsTxt = (v.items || []).map((i) => `${escHtml(i.productoNombre)} (${escHtml(i.talle)}) x${i.cantidad}`).join(", ");
    const meta = [formatDateTime(v.fecha), v.formaPago || "", v.cliente || ""].filter(Boolean).join(" · ");
    return `
      <div class="venta-row-recent ${v.anulada ? "is-cancelled" : ""}">
        <div style="flex:1;min-width:200px;">
          <div style="font-weight:700;${v.anulada ? "text-decoration:line-through;opacity:.6;" : ""}">
            ${itemsTxt}
            ${v.anulada ? '<span class="a-pill agotado" style="margin-left:6px;">Anulada</span>' : ""}
          </div>
          <div style="font-size:.77rem;color:var(--muted);">${escHtml(meta)}</div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <strong style="${v.anulada ? "text-decoration:line-through;opacity:.55;" : ""}">${fmt.format(v.total)}</strong>
          ${!v.anulada ? `
            <button class="btn btn-outline btn-sm" data-qd-change="${escAttr(v.id)}" type="button">🔄 Cambiar</button>
            <button class="btn btn-danger btn-sm" data-qd-cancel="${escAttr(v.id)}" type="button">↩ Anular</button>
          ` : ""}
        </div>
      </div>`;
  }).join("");

  $$("[data-qd-cancel]", cont).forEach((b) =>
    b.addEventListener("click", () => {
      const v = state.ventas.find((x) => x.id === b.getAttribute("data-qd-cancel"));
      if (v) openCancelSaleModal(v);
    })
  );
  $$("[data-qd-change]", cont).forEach((b) =>
    b.addEventListener("click", () => {
      const v = state.ventas.find((x) => x.id === b.getAttribute("data-qd-change"));
      if (v) openExchangeModal(v);
    })
  );
}

export function renderQuickDesk() {
  renderWaLinks();
  renderTalleFilterPills();
  renderQuickGrid();
  renderQuickDock();
  renderQuickRecentSales();
}

export function initQuickDeskEvents() {
  const searchInp = $("#qd-search");
  const clearBtn = $("#qd-search-clear");
  if (searchInp) {
    searchInp.addEventListener("input", () => {
      qd.search = searchInp.value;
      if (clearBtn) clearBtn.classList.toggle("hidden", !qd.search);
      renderQuickGrid();
    });
  }
  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      qd.search = "";
      if (searchInp) { searchInp.value = ""; searchInp.focus(); }
      clearBtn.classList.add("hidden");
      renderQuickGrid();
    });
  }
  const chgBtn = $("#qd-cambio-btn");
  if (chgBtn) {
    chgBtn.addEventListener("click", () => openExchangeModal(null));
  }
}
