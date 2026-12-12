import { fmt, escHtml, waLink } from "../shared/format.js";
import { $, $$, toast } from "../shared/ui.js";
import { getProductTalles } from "../shared/stock.js";

const CART_KEY = "uniformar_cart";

export function loadCart() {
  try {
    return JSON.parse(localStorage.getItem(CART_KEY) || "[]");
  } catch (e) {
    return [];
  }
}

export function saveCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
  renderCartBadge(cart);
}

export function renderCartBadge(cart) {
  const badge = $("#cart-count");
  if (!badge) return;
  const total = cart.reduce((s, i) => s + i.cantidad, 0);
  badge.textContent = total;
  badge.classList.toggle("hidden", total === 0);
}

export function addToCart(state, p, talleObj) {
  const existente = state.cart.find(
    (i) => i.productoId === p.id && String(i.talle).toUpperCase() === String(talleObj.talle).toUpperCase()
  );
  const enCarrito = existente ? existente.cantidad : 0;
  if (enCarrito + 1 > Number(talleObj.stock)) {
    toast("Ya tenés en el carrito todo el stock disponible de ese talle.", true);
    return;
  }
  if (existente) {
    existente.cantidad += 1;
  } else {
    state.cart.push({
      productoId: p.id,
      productoNombre: p.nombre,
      colorNombre: p.color || "",
      talle: talleObj.talle,
      cantidad: 1,
      precioUnitario: Number(talleObj.precio) || 0
    });
  }
  saveCart(state.cart);
  toast(`Agregado al carrito: ${p.nombre} (Talle ${talleObj.talle})`);
}

function cartTotal(cart) {
  return cart.reduce((s, i) => s + i.precioUnitario * i.cantidad, 0);
}

export function closeCartModal() {
  const root = $("#modal-root");
  if (root) root.innerHTML = "";
}

export function openCartModal(state) {
  const preciosOn = !(state.config && state.config.mostrarPrecios === false);
  const itemsHtml = state.cart.map((i, idx) => `
    <div class="product-row" style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid #eee;">
      <div style="flex:1;">
        <div style="font-weight:700;">${escHtml(i.productoNombre)}</div>
        <div style="font-size:.82rem;color:var(--muted,#777);">${i.colorNombre ? escHtml(i.colorNombre) + " · " : ""}Talle ${escHtml(i.talle)}${preciosOn ? " · " + fmt.format(i.precioUnitario) : ""}</div>
      </div>
      <div style="display:flex;align-items:center;gap:6px;">
        <button class="btn btn-outline btn-sm" data-cartminus="${idx}" type="button" style="padding:2px 10px;">−</button>
        <span>${i.cantidad}</span>
        <button class="btn btn-outline btn-sm" data-cartplus="${idx}" type="button" style="padding:2px 10px;">+</button>
      </div>
      <button class="btn btn-danger btn-sm" data-cartrm="${idx}" type="button">✕</button>
    </div>`).join("");

  const c = state.config || {};
  $("#modal-root").innerHTML = `
  <div class="modal-overlay" id="cart-overlay">
    <div class="modal" style="grid-template-columns:1fr;max-width:520px;">
      <button class="modal-close" id="cart-close" type="button">✕</button>
      <div class="modal-body" style="padding:30px;">
        <h2 style="margin-bottom:14px;">Tu carrito</h2>
        ${state.cart.length ? itemsHtml : `<p style="color:var(--muted,#777);">Todavía no agregaste nada. Elegí un producto y tocá "Agregar al carrito".</p>`}
        ${state.cart.length && preciosOn ? `<div style="text-align:right;font-size:1.2rem;font-weight:800;margin-top:14px;">Total: ${fmt.format(cartTotal(state.cart))}</div>` : ""}
        ${state.cart.length ? `
          <a class="btn btn-primary btn-block" style="margin-top:18px;" id="cart-checkout">💬 Finalizar pedido por WhatsApp</a>
          <button class="btn btn-outline btn-block" style="margin-top:10px;" id="cart-vaciar" type="button">Vaciar carrito</button>
        ` : ""}
      </div>
    </div>
  </div>`;

  $("#cart-overlay").addEventListener("click", (e) => {
    if (e.target.id === "cart-overlay") closeCartModal();
  });
  $("#cart-close").addEventListener("click", closeCartModal);

  $$("[data-cartplus]").forEach((b) => b.addEventListener("click", () => {
    const idx = +b.getAttribute("data-cartplus");
    const item = state.cart[idx];
    const prod = state.products.find((p) => p.id === item.productoId);
    const talleObj = prod && getProductTalles(prod).find(
      (t) => String(t.talle).toUpperCase() === String(item.talle).toUpperCase()
    );
    if (talleObj && item.cantidad + 1 > Number(talleObj.stock)) {
      toast("No queda más stock de ese talle.", true);
      return;
    }
    item.cantidad += 1;
    saveCart(state.cart);
    openCartModal(state);
  }));

  $$("[data-cartminus]").forEach((b) => b.addEventListener("click", () => {
    const idx = +b.getAttribute("data-cartminus");
    state.cart[idx].cantidad -= 1;
    if (state.cart[idx].cantidad <= 0) state.cart.splice(idx, 1);
    saveCart(state.cart);
    openCartModal(state);
  }));

  $$("[data-cartrm]").forEach((b) => b.addEventListener("click", () => {
    state.cart.splice(+b.getAttribute("data-cartrm"), 1);
    saveCart(state.cart);
    openCartModal(state);
  }));

  const vaciarBtn = $("#cart-vaciar");
  if (vaciarBtn) vaciarBtn.addEventListener("click", () => {
    state.cart = [];
    saveCart(state.cart);
    openCartModal(state);
  });

  const checkoutBtn = $("#cart-checkout");
  if (checkoutBtn) {
    const lineas = state.cart
      .map((i) => `• ${i.productoNombre}${i.colorNombre && !i.productoNombre.toLowerCase().includes(i.colorNombre.toLowerCase()) ? " (" + i.colorNombre + ")" : ""} — talle ${i.talle} — x${i.cantidad}`)
      .join("\n");
    const totalTxt = preciosOn ? `\n\nTotal aprox: ${fmt.format(cartTotal(state.cart))}` : "";
    const texto = `Hola! Quiero consultar por estos productos:\n${lineas}${totalTxt}`;
    checkoutBtn.href = waLink(c.whatsapp, texto);
    checkoutBtn.target = "_blank";
    checkoutBtn.rel = "noopener";
  }
}
