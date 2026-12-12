import { fmt, escHtml, escAttr, uid } from "../shared/format.js";
import { $, $$, toast } from "../shared/ui.js";
import { state, callAdminApi } from "./state.js";

export function updateClientesDatalist() {
  $("#clientes-list").innerHTML = state.clientes
    .map((c) => `<option value="${escAttr(c.nombre)}">`)
    .join("");
}

export function renderClientesCards() {
  const conDeuda = state.clientes.filter((c) => (Number(c.montoAdeudado) || 0) > 0);
  const totalAdeudado = conDeuda.reduce((s, c) => s + (Number(c.montoAdeudado) || 0), 0);
  const cards = [
    { label: "Clientes", value: state.clientes.length },
    { label: "Con cuenta corriente", value: conDeuda.length, cls: conDeuda.length ? "warn" : "" },
    { label: "Total adeudado", value: fmt.format(totalAdeudado), cls: totalAdeudado ? "warn" : "" }
  ];
  $("#clientes-cards").innerHTML = cards
    .map((c) => `<div class="dash-card ${c.cls || ""}"><div class="dc-label">${escHtml(c.label)}</div><div class="dc-value">${escHtml(c.value)}</div></div>`)
    .join("");
}

async function guardarClientes() {
  try {
    await callAdminApi("/api/guardar-clientes", { clientes: state.clientes });
    renderClientesPanel();
    renderClientesCards();
    updateClientesDatalist();
    toast("Clientes guardados ✓");
  } catch (err) {
    toast(err.message || "No se pudieron guardar los clientes", true, true);
  }
}

async function registrarPagoCliente(clienteId) {
  const cliente = state.clientes.find((c) => c.id === clienteId);
  if (!cliente) return;
  const montoStr = prompt(
    `Pago de ${cliente.nombre} — deuda actual: ${fmt.format(Number(cliente.montoAdeudado) || 0)}\n¿Cuánto pagó?`
  );
  if (montoStr === null) return;
  const monto = Number(montoStr);
  if (!Number.isFinite(monto) || monto <= 0) { toast("Monto inválido", true); return; }
  try {
    const data = await callAdminApi("/api/registrar-pago-cliente", { clienteId, monto });
    const idx = state.clientes.findIndex((c) => c.id === clienteId);
    if (idx >= 0) state.clientes[idx] = data.cliente;
    renderClientesPanel();
    renderClientesCards();
    toast("Pago registrado ✓");
  } catch (err) {
    toast(err.message || "No se pudo registrar el pago", true, true);
  }
}

export function renderClientesPanel() {
  const cont = $("#clientes-list-panel");
  if (!state.clientes.length) {
    cont.innerHTML = `<p style="color:var(--muted);">Todavía no hay clientes cargados. Se crean solos al marcar una venta como "fiado", o podés agregar uno acá.</p>`;
    return;
  }
  cont.innerHTML =
    state.clientes
      .map((c, i) => {
        const deuda = Number(c.montoAdeudado) || 0;
        const comprasCliente = state.ventas.filter((v) => !v.anulada && v.clienteId === c.id);
        const totalComprado = comprasCliente.reduce((s, v) => s + (v.total || 0), 0);
        return `
      <div class="product-row" data-clirow="${i}" style="flex-wrap:wrap;">
        <div style="flex:1;min-width:220px;display:grid;grid-template-columns:1.2fr 1fr 1.4fr;gap:8px;">
          <input class="cli-nombre" value="${escAttr(c.nombre || "")}" placeholder="Nombre">
          <input class="cli-telefono" value="${escAttr(c.telefono || "")}" placeholder="Teléfono">
          <input class="cli-direccion" value="${escAttr(c.direccion || "")}" placeholder="Dirección">
        </div>
        <div style="text-align:right;">
          ${deuda > 0 ? `<span class="a-pill bajo">Debe ${fmt.format(deuda)}</span>` : `<span class="pmeta">Sin deuda</span>`}
          <div class="pmeta">${comprasCliente.length} compra(s) · ${fmt.format(totalComprado)} histórico</div>
        </div>
        ${deuda > 0 ? `<button class="btn btn-outline btn-sm" data-pagocli="${escAttr(c.id)}" type="button">Registrar pago</button>` : ""}
        <button class="btn btn-danger btn-sm" data-rmcli="${i}" type="button">Eliminar</button>
      </div>`;
      })
      .join("") +
    `<button class="btn btn-navy btn-sm" id="cli-save-btn" type="button" style="margin-top:12px;">Guardar clientes</button>`;

  $$("[data-rmcli]", cont).forEach((b) =>
    b.addEventListener("click", () => {
      if (!confirm("¿Eliminar este cliente?")) return;
      state.clientes.splice(+b.getAttribute("data-rmcli"), 1);
      guardarClientes();
    })
  );
  $$("[data-pagocli]", cont).forEach((b) =>
    b.addEventListener("click", () => registrarPagoCliente(b.getAttribute("data-pagocli")))
  );
  $("#cli-save-btn").addEventListener("click", () => {
    $$("[data-clirow]", cont).forEach((row, i) => {
      if (!state.clientes[i]) return;
      state.clientes[i].nombre = $(".cli-nombre", row).value.trim();
      state.clientes[i].telefono = $(".cli-telefono", row).value.trim();
      state.clientes[i].direccion = $(".cli-direccion", row).value.trim();
    });
    guardarClientes();
  });
}

export function initClientsEvents() {
  $("#cli-new-btn").addEventListener("click", () => {
    state.clientes.push({
      id: uid("cli"),
      nombre: "",
      telefono: "",
      direccion: "",
      notas: "",
      montoAdeudado: 0,
      creadoEn: new Date().toISOString()
    });
    renderClientesPanel();
  });
}
