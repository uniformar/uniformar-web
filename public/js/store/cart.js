import { fmt, escHtml, escAttr, waLink } from "../shared/format.js";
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
    return false;
  }
  const img = (p.imagenes && p.imagenes[0]) || "";
  if (existente) {
    existente.cantidad += 1;
    if (img) existente.imagen = img;
  } else {
    state.cart.push({
      productoId: p.id,
      productoNombre: p.nombre,
      colorNombre: p.color || "",
      talle: talleObj.talle,
      cantidad: 1,
      precioUnitario: Number(talleObj.precio) || 0,
      imagen: img
    });
  }
  saveCart(state.cart);
  toast(`Agregado al carrito: ${p.nombre} (Talle ${talleObj.talle})`);
  return true;
}

function cartTotal(cart) {
  return cart.reduce((s, i) => s + i.precioUnitario * i.cantidad, 0);
}

export function closeCartModal() {
  const root = $("#modal-root");
  if (root) root.innerHTML = "";
  document.body.classList.remove("modal-open");
}

export function openCartModal(state) {
  const preciosOn = !(state.config && state.config.mostrarPrecios === false);

  const itemsHtml = state.cart.map((i, idx) => {
    const prod = state.products.find((p) => p.id === i.productoId);
    const thumb = i.imagen || (prod && prod.imagenes && prod.imagenes[0]) || "";
    return `
    <div class="cart-item-row">
      <div class="cart-item-thumb">
        ${thumb ? `<img src="${escAttr(thumb)}" alt="">` : "<span>Sin foto</span>"}
      </div>
      <div class="cart-item-info">
        <div class="cart-item-name">${escHtml(i.productoNombre)}</div>
        <div class="cart-item-meta">Talle <strong>${escHtml(i.talle)}</strong>${preciosOn ? " · " + fmt.format(i.precioUnitario) : ""}</div>
      </div>
      <div class="cart-item-qty">
        <button class="cart-qty-btn" data-cartminus="${idx}" type="button" aria-label="Restar">−</button>
        <span>${i.cantidad}</span>
        <button class="cart-qty-btn" data-cartplus="${idx}" type="button" aria-label="Sumar">+</button>
      </div>
      <button class="cart-rm-btn" data-cartrm="${idx}" type="button" aria-label="Quitar">✕</button>
    </div>`;
  }).join("");

  const c = state.config || {};
  const totalPrendas = state.cart.reduce((s, i) => s + i.cantidad, 0);

  document.body.classList.add("modal-open");
  $("#modal-root").innerHTML = `
  <div class="modal-overlay" id="cart-overlay">
    <div class="modal modal--narrow">
      <button class="modal-close" id="cart-close" type="button" aria-label="Cerrar carrito">✕</button>
      <div class="modal-body" style="padding:26px;">
        <h2 style="margin-bottom:4px;">Tu pedido ${totalPrendas ? `(${totalPrendas})` : ""}</h2>
        <p style="font-size:.86rem;color:var(--color-gray-600);margin:0 0 14px;">
          Armá tu selección y enviala en un solo mensaje de WhatsApp para coordinar pago y entrega.
        </p>
        <div class="cart-list">
          ${state.cart.length ? itemsHtml : `<div class="cart-empty">Todavía no agregaste productos. Elegí tu talle y tocá "Agregar al carrito".</div>`}
        </div>
        ${state.cart.length && preciosOn ? `<div class="cart-summary-total"><span>Total estimado</span><strong>${fmt.format(cartTotal(state.cart))}</strong></div>` : ""}
        ${state.cart.length ? `
          <a class="btn btn-primary btn-block" style="margin-top:14px;" id="cart-checkout">💬 Enviar pedido por WhatsApp</a>
          <button class="btn btn-outline btn-block btn-sm" style="margin-top:8px;" id="cart-vaciar" type="button">Vaciar carrito</button>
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
      .map((i) => `• ${i.productoNombre} — Talle ${i.talle} — x${i.cantidad}${preciosOn ? " (" + fmt.format(i.precioUnitario * i.cantidad) + ")" : ""}`)
      .join("\n");
    const totalTxt = preciosOn ? `\n\nTotal estimado: ${fmt.format(cartTotal(state.cart))}` : "";
    const texto = `¡Hola! Quiero consultar por este pedido desde la web:\n${lineas}${totalTxt}`;
    checkoutBtn.href = waLink(c.whatsapp, texto);
    checkoutBtn.target = "_blank";
    checkoutBtn.rel = "noopener";
  }
}
