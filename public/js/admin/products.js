import { fmt, escHtml, escAttr, norm, uid, canonicalTalle } from "../shared/format.js";
import { $, $$, toast } from "../shared/ui.js";
import { getProductTalles, totalStock, availableTalles } from "../shared/stock.js";
import { state, saveProductApi, deleteProductApi, reorderProductsApi, callAdminApi, notifyRefresh } from "./state.js";
import { uploadImageFile } from "./media.js";

const prodUi = { filtro: "todos" };

export function setProductQuickFilter(filtro) {
  prodUi.filtro = filtro || "todos";
  $$("[data-prod-filtro]").forEach((b) => b.classList.toggle("active", b.getAttribute("data-prod-filtro") === prodUi.filtro));
  renderProductList();
}

const COLOR_GRUPOS = [
  "Negro", "Blanco", "Azul", "Celeste", "Turquesa", "Verde", "Rosa",
  "Violeta", "Bordó", "Rojo", "Gris", "Beige", "Amarillo", "Naranja", "Estampado", "Otro"
];

const TELAS_SUGERIDAS = [
  "Acrocel", "Batista", "Arciel", "Spandex / Elastizado", "Poplin", "Gabardina"
];

function blankProduct() {
  return {
    id: uid("p"),
    schemaVersion: 2,
    nombre: "",
    modeloBase: "",
    color: "",
    colorHex: "#05396C",
    colorGrupo: "",
    tela: "",
    sku: "",
    categoria: "Ambo",
    costo: "",
    descripcion: "",
    activo: true,
    destacado: false,
    nuevo: false,
    imagenes: [],
    talles: [{ talle: "S", stock: 0, precio: "", precioAnterior: "" }]
  };
}

export function renderProductList() {
  $("#count-tag").textContent = `(${state.products.length})`;
  const list = $("#product-list");
  if (!state.products.length) {
    list.innerHTML = `<p style="color:var(--muted);">Todavía no cargaste productos. Tocá "+ Nuevo producto" para empezar.</p>`;
    return;
  }

  const qEl = $("#prod-search");
  const q = qEl ? norm(qEl.value.trim()) : "";
  const items = state.products
    .map((p, origIdx) => ({ p, origIdx }))
    .filter(({ p }) => {
      if (prodUi.filtro === "sinfoto" && p.imagenes && p.imagenes.length) return false;
      if (prodUi.filtro === "sincosto" && Number(p.costo) > 0) return false;
      if (prodUi.filtro === "ocultosstock" && !(p.activo === false && totalStock(p) > 0)) return false;
      if (prodUi.filtro === "nuevos" && !p.nuevo) return false;
      if (!q) return true;
      const hay = norm(`${p.nombre} ${p.modeloBase || ""} ${p.color || ""} ${p.colorGrupo || ""} ${p.tela || ""} ${p.categoria || ""} ${p.sku || ""}`);
      return q.split(/\s+/).every((w) => hay.includes(w));
    });

  if (!items.length) {
    list.innerHTML = `<p style="color:var(--muted);">No hay productos que coincidan con "${escHtml(qEl.value.trim())}".</p>`;
    return;
  }

  const canReorder = !q && prodUi.filtro === "todos";

  list.innerHTML = items
    .map(({ p, origIdx }) => {
      const avail = availableTalles(p);
      const tallesInfo = avail.length ? `Disponibles: ${avail.join(", ")}` : "Sin stock";
      return `
    <div class="product-row" style="flex-wrap:wrap;">
      ${canReorder ? `
      <div style="display:flex;flex-direction:column;gap:2px;">
        <button class="btn btn-outline btn-sm" style="padding:2px 8px;" data-moveup="${origIdx}" type="button" ${origIdx === 0 ? "disabled" : ""}>▲</button>
        <button class="btn btn-outline btn-sm" style="padding:2px 8px;" data-movedown="${origIdx}" type="button" ${origIdx === state.products.length - 1 ? "disabled" : ""}>▼</button>
      </div>` : ""}
      ${p.imagenes && p.imagenes[0] ? `<img src="${escAttr(p.imagenes[0])}" loading="lazy" alt="">` : `<div style="width:52px;height:52px;border-radius:8px;background:var(--arena);"></div>`}
      <div style="flex:1;min-width:200px;">
        <span class="pname">${escHtml(p.nombre || "(sin nombre)")}</span>
        ${p.activo === false ? '<span class="tag-off">Oculto</span>' : ""}
        ${p.color ? `<span class="swatch-dot" style="display:inline-block;vertical-align:middle;margin-left:6px;background:${escAttr(p.colorHex || "#05396C")}" title="${escAttr(p.color)}"></span>` : ""}
        <div class="pmeta">
          ${p.sku ? escHtml(p.sku) + " · " : ""}${escHtml(p.categoria || "—")}${p.tela ? " · " + escHtml(p.tela) : ""} · Stock: <strong>${totalStock(p)}</strong> (${escHtml(tallesInfo)})${p.costo ? " · Costo: " + fmt.format(p.costo) : ""}
        </div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button class="btn btn-outline btn-sm" data-edit="${escAttr(p.id)}" type="button">Editar</button>
        <button class="btn btn-outline btn-sm" data-dup="${escAttr(p.id)}" type="button" title="Crear otro color de este modelo">Duplicar color</button>
        <button class="btn btn-danger btn-sm" data-del="${escAttr(p.id)}" type="button">Eliminar</button>
      </div>
    </div>`;
    })
    .join("");

  $$("[data-edit]", list).forEach((b) => b.addEventListener("click", () => openProductModal(b.getAttribute("data-edit"))));
  $$("[data-dup]", list).forEach((b) => b.addEventListener("click", () => duplicateAsNewColor(b.getAttribute("data-dup"))));
  $$("[data-del]", list).forEach((b) => b.addEventListener("click", () => deleteProduct(b.getAttribute("data-del"))));
  $$("[data-moveup]", list).forEach((b) => b.addEventListener("click", () => moveProduct(+b.getAttribute("data-moveup"), -1)));
  $$("[data-movedown]", list).forEach((b) => b.addEventListener("click", () => moveProduct(+b.getAttribute("data-movedown"), 1)));
}

async function moveProduct(index, dir) {
  const j = index + dir;
  if (j < 0 || j >= state.products.length) return;
  [state.products[index], state.products[j]] = [state.products[j], state.products[index]];
  renderProductList();
  await reorderProductsApi(state.products.map((p) => p.id));
}

async function deleteProduct(id) {
  const p = state.products.find((x) => x.id === id);
  if (!p) return;
  if (!confirm(`¿Eliminar "${p.nombre}"? Esta acción no se puede deshacer.`)) return;
  const ok = await deleteProductApi(id);
  if (ok) notifyRefresh("products");
}

function duplicateAsNewColor(id) {
  const orig = state.products.find((x) => x.id === id);
  if (!orig) return;
  const base = orig.modeloBase || orig.nombre;
  state.editing = {
    id: uid("p"),
    schemaVersion: 2,
    nombre: `${base} ()`,
    modeloBase: base,
    color: "",
    colorHex: "#05396C",
    colorGrupo: "",
    tela: orig.tela || "",
    sku: "",
    categoria: orig.categoria || "Ambo",
    costo: orig.costo || "",
    descripcion: orig.descripcion || "",
    activo: true,
    destacado: false,
    nuevo: false,
    imagenes: [],
    talles: getProductTalles(orig).map((t) => ({
      talle: t.talle,
      stock: 0,
      precio: t.precio || "",
      precioAnterior: ""
    }))
  };
  state.editingOriginalStocks = null;
  renderProductModal();
  toast("Duplicado con stock en 0. Completá el color, cargá fotos y guardá.");
}

function openProductModal(id) {
  if (id) {
    const found = state.products.find((p) => p.id === id);
    if (!found) return;
    state.editing = JSON.parse(JSON.stringify(found));
    const origMap = {};
    getProductTalles(found).forEach((t) => {
      origMap[String(t.talle || "").toUpperCase()] = Number(t.stock) || 0;
    });
    state.editingOriginalStocks = origMap;
  } else {
    state.editing = blankProduct();
    state.editingOriginalStocks = null;
  }
  renderProductModal();
}

export function closeProductModal() {
  $("#modal-root").innerHTML = "";
  state.editing = null;
  state.editingOriginalStocks = null;
}

function syncFieldsToEditing() {
  const p = state.editing;
  if (!p) return;
  const setVal = (sel, prop) => { const el = $(sel); if (el) p[prop] = el.value; };
  setVal("#p-nombre", "nombre");
  setVal("#p-modelobase", "modeloBase");
  setVal("#p-color", "color");
  setVal("#p-colorhex", "colorHex");
  setVal("#p-colorgrupo", "colorGrupo");
  setVal("#p-tela", "tela");
  setVal("#p-sku", "sku");
  setVal("#p-categoria", "categoria");
  setVal("#p-costo", "costo");
  setVal("#p-desc", "descripcion");
  const activoEl = $("#p-activo"), destEl = $("#p-destacado"), nuevoEl = $("#p-nuevo");
  if (activoEl) p.activo = activoEl.checked;
  if (destEl) p.destacado = destEl.checked;
  if (nuevoEl) p.nuevo = nuevoEl.checked;

  const rows = $$(".talle-row");
  if (rows.length) {
    p.talles = rows.map((row) => ({
      talle: $(".t-talle", row).value,
      stock: $(".t-stock", row).value,
      precio: $(".t-precio", row).value,
      precioAnterior: $(".t-precio-ant", row).value
    }));
  }
}

async function saveProductFromModal() {
  syncFieldsToEditing();
  const p = state.editing;
  p.nombre = (p.nombre || "").trim();
  if (!p.nombre) { toast("Ponele un nombre al producto", true); return; }

  p.talles = (p.talles || [])
    .map((t) => ({
      talle: canonicalTalle(t.talle),
      stock: Math.max(0, Number(t.stock) || 0),
      precio: Math.max(0, Number(t.precio) || 0),
      precioAnterior: Math.max(0, Number(t.precioAnterior) || 0)
    }))
    .filter((t) => t.talle);

  const btn = $("#p-save");
  btn.disabled = true;
  btn.textContent = "Guardando…";

  const saved = await saveProductApi(p, state.editingOriginalStocks, "Producto guardado ✓");
  if (saved) {
    closeProductModal();
    notifyRefresh("products");
  } else {
    btn.disabled = false;
    btn.textContent = "Guardar producto";
  }
}

function renderProductModal() {
  const p = state.editing;
  const esEdicion = !!(p.id && state.products.some((x) => x.id === p.id));

  const imgsHtml = (p.imagenes || [])
    .map(
      (im, i) => `
    <div class="img-item">
      <img src="${escAttr(im)}" alt="">
      ${i === 0 ? '<span class="badge" style="position:absolute;bottom:4px;left:4px;top:auto;font-size:.6rem;padding:2px 6px;">Portada</span>' : ""}
      <button class="rm" data-rmimg="${i}" type="button">✕</button>
      <div style="position:absolute;bottom:4px;right:4px;display:flex;gap:2px;">
        ${i > 0 ? `<button class="btn btn-outline btn-sm" style="padding:1px 6px;font-size:.7rem;background:#fff;" data-imgleft="${i}" type="button">◀</button>` : ""}
        ${i < p.imagenes.length - 1 ? `<button class="btn btn-outline btn-sm" style="padding:1px 6px;font-size:.7rem;background:#fff;" data-imgright="${i}" type="button">▶</button>` : ""}
      </div>
    </div>`
    )
    .join("");

  const tallesHtml = (p.talles || [])
    .map(
      (t, ti) => `
    <div class="talle-row" data-talle-idx="${ti}">
      <input class="t-talle" list="talles-list" placeholder="Talle" value="${escAttr(t.talle || "")}">
      <input class="t-stock" type="number" min="0" placeholder="Stock" value="${escAttr(t.stock ?? "")}">
      <input class="t-precio" type="number" min="0" placeholder="Precio $" value="${escAttr(t.precio ?? "")}">
      <input class="t-precio-ant" type="number" min="0" placeholder="Antes $ (oferta)" value="${escAttr(t.precioAnterior || "")}" style="width:125px;">
      <button class="btn btn-danger btn-sm" data-rmtalle="${ti}" type="button">✕</button>
    </div>`
    )
    .join("");

  const catOptions = (state.categorias.length
    ? state.categorias.map((c) => c.nombre)
    : ["Ambo", "Chaqueta", "Pantalón", "Set", "Accesorios"]
  )
    .map((n) => `<option>${escHtml(n)}</option>`)
    .join("");

  const grupoOptions = `<option value="">Automático</option>` +
    COLOR_GRUPOS.map((g) => `<option value="${escAttr(g)}" ${p.colorGrupo === g ? "selected" : ""}>${escHtml(g)}</option>`).join("");

  const telasDatalist = TELAS_SUGERIDAS.map((t) => `<option value="${escAttr(t)}">`).join("");

  $("#modal-root").innerHTML = `
  <div class="modal-overlay" id="p-overlay">
    <div class="modal" style="grid-template-columns:1fr;max-width:740px;">
      <button class="modal-close" id="p-close" type="button">✕</button>
      <div class="modal-body" style="padding:28px;">
        <h2 style="margin-bottom:4px;">${esEdicion ? "Editar producto" : "Nuevo producto"}</h2>

        <div class="row-2">
          <div class="field"><label>Nombre en tienda</label><input id="p-nombre" value="${escAttr(p.nombre || "")}" placeholder="Ej: Ambo Yazmin (Azul Francia / Rosa)"></div>
          <div class="field"><label>Modelo base <span style="font-weight:400;color:var(--muted);">(vincula otros colores)</span></label><input id="p-modelobase" value="${escAttr(p.modeloBase || "")}" placeholder="Ej: Ambo Yazmin"></div>
        </div>

        <div class="row-3">
          <div class="field"><label>Color / Combinación</label><input id="p-color" value="${escAttr(p.color || "")}" placeholder="Ej: Azul Francia / Rosa"></div>
          <div class="field"><label>Familia de color (filtro)</label><select id="p-colorgrupo">${grupoOptions}</select></div>
          <div class="field"><label>Muestra</label><input type="color" id="p-colorhex" value="${escAttr(p.colorHex || "#05396C")}" style="padding:4px;height:42px;"></div>
        </div>

        <div class="row-3">
          <div class="field"><label>Categoría</label><input id="p-categoria" list="cats-list" value="${escAttr(p.categoria || "")}" placeholder="Ambo, Chaqueta…"><datalist id="cats-list">${catOptions}</datalist></div>
          <div class="field"><label>Tela (opcional)</label><input id="p-tela" list="telas-list" value="${escAttr(p.tela || "")}" placeholder="Ej: Acrocel, Batista…"><datalist id="telas-list">${telasDatalist}</datalist></div>
          <div class="field"><label>Costo $ (opcional)</label><input id="p-costo" type="number" min="0" value="${escAttr(p.costo || "")}" placeholder="$"></div>
        </div>

        <div class="row-2">
          <div class="field"><label>SKU / código (opcional)</label><input id="p-sku" value="${escAttr(p.sku || "")}" placeholder="Ej: YAZ-AZR"></div>
          <div class="field" style="align-self:end;">
            <label style="display:flex;gap:6px;align-items:center;"><input type="checkbox" id="p-activo" ${p.activo !== false ? "checked" : ""}> Visible en la tienda</label>
            <label style="display:flex;gap:6px;align-items:center;margin-top:6px;"><input type="checkbox" id="p-destacado" ${p.destacado ? "checked" : ""}> Destacado</label>
            <label style="display:flex;gap:6px;align-items:center;margin-top:6px;"><input type="checkbox" id="p-nuevo" ${p.nuevo ? "checked" : ""}> Marcar como "Nuevo"</label>
          </div>
        </div>

        <div class="field"><label>Descripción</label><textarea id="p-desc" placeholder="Calce, bolsillos, detalles de confección...">${escHtml(p.descripcion || "")}</textarea></div>

        <div class="field">
          <label>Fotos <span style="font-weight:400;color:var(--muted);">(la primera es la portada — se guardan optimizadas)</span></label>
          <div class="imgs-grid" id="imgs-grid">${imgsHtml}</div>
          <label class="upload-box" id="p-upload-label">📷 Subir foto(s)<input type="file" id="p-img-input" accept="image/*" multiple style="display:none;"></label>
        </div>

        <div class="field">
          <label>Talles, stock y precio <span style="font-weight:400;color:var(--muted);">(si no tocás el stock acá, se preserva cualquier venta reciente de otro dispositivo)</span></label>
          <datalist id="talles-list"><option>XS</option><option>S</option><option>M</option><option>L</option><option>XL</option><option>2XL</option><option>3XL</option><option>4XL</option><option>5XL</option><option>6XL</option></datalist>
          <div class="talles-wrap">${tallesHtml}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
            <button class="btn btn-outline btn-sm" id="add-talle-btn" type="button">+ Agregar talle</button>
            <button class="btn btn-outline btn-sm" id="add-curve-btn" type="button">+ Curva XS a 2XL</button>
          </div>
        </div>

        <div style="display:flex; gap:10px; margin-top:10px;">
          <button class="btn btn-navy btn-block" id="p-save" type="button">Guardar producto</button>
        </div>
      </div>
    </div>
  </div>`;

  $("#p-overlay").addEventListener("click", (e) => { if (e.target.id === "p-overlay") closeProductModal(); });
  $("#p-close").addEventListener("click", closeProductModal);

  $("#p-img-input").addEventListener("change", async (e) => {
    const files = [...e.target.files];
    if (!files.length) return;
    syncFieldsToEditing();
    const label = $("#p-upload-label");
    if (label) label.textContent = `Subiendo ${files.length} foto(s)…`;
    for (const f of files) {
      try {
        const url = await uploadImageFile(f, { maxDim: 1000, mime: "image/jpeg", quality: 0.82 });
        p.imagenes.push(url);
      } catch (err) {
        toast("No se pudo subir una imagen: " + (err.message || ""), true);
      }
    }
    renderProductModal();
  });

  $$("[data-rmimg]").forEach((b) =>
    b.addEventListener("click", () => {
      syncFieldsToEditing();
      p.imagenes.splice(+b.getAttribute("data-rmimg"), 1);
      renderProductModal();
    })
  );
  $$("[data-imgleft]").forEach((b) =>
    b.addEventListener("click", () => {
      syncFieldsToEditing();
      const i = +b.getAttribute("data-imgleft");
      [p.imagenes[i - 1], p.imagenes[i]] = [p.imagenes[i], p.imagenes[i - 1]];
      renderProductModal();
    })
  );
  $$("[data-imgright]").forEach((b) =>
    b.addEventListener("click", () => {
      syncFieldsToEditing();
      const i = +b.getAttribute("data-imgright");
      [p.imagenes[i + 1], p.imagenes[i]] = [p.imagenes[i], p.imagenes[i + 1]];
      renderProductModal();
    })
  );

  $("#add-talle-btn").addEventListener("click", () => {
    syncFieldsToEditing();
    const lastPrice = p.talles.length ? p.talles[p.talles.length - 1].precio : "";
    p.talles.push({ talle: "", stock: 0, precio: lastPrice, precioAnterior: "" });
    renderProductModal();
  });

  $("#add-curve-btn").addEventListener("click", () => {
    syncFieldsToEditing();
    const refPrice = (p.talles.find((t) => Number(t.precio) > 0) || {}).precio || "";
    const precioStr = prompt("Precio base para los talles nuevos (dejá vacío si lo completás después):", String(refPrice));
    if (precioStr === null) return;
    const precio = Number(precioStr) || 0;
    const existing = new Set((p.talles || []).map((t) => canonicalTalle(t.talle).toUpperCase()));
    ["XS", "S", "M", "L", "XL", "2XL"].forEach((sz) => {
      if (!existing.has(sz)) {
        p.talles.push({ talle: sz, stock: 0, precio: precio || "", precioAnterior: "" });
      }
    });
    renderProductModal();
  });

  $$("[data-rmtalle]").forEach((b) =>
    b.addEventListener("click", () => {
      syncFieldsToEditing();
      p.talles.splice(+b.getAttribute("data-rmtalle"), 1);
      renderProductModal();
    })
  );

  $("#p-save").addEventListener("click", saveProductFromModal);
}

/* ---------------- ACTUALIZACIÓN MASIVA DE PRECIOS ---------------- */
export function populateBulkPriceFilters() {
  const catSel = $("#bp-categoria");
  const telaSel = $("#bp-tela");
  if (!catSel || !telaSel) return;
  const cats = [...new Set(state.products.map((p) => p.categoria).filter(Boolean))].sort();
  const telas = [...new Set(state.products.map((p) => p.tela).filter(Boolean))].sort();
  catSel.innerHTML = `<option value="">Todas las categorías</option>` + cats.map((c) => `<option value="${escAttr(c)}">${escHtml(c)}</option>`).join("");
  telaSel.innerHTML = `<option value="">Todas las telas</option>` + telas.map((t) => `<option value="${escAttr(t)}">${escHtml(t)}</option>`).join("");
}

function getBulkPricePayload(preview) {
  return {
    modo: $("#bp-modo").value,
    valor: Number($("#bp-valor").value),
    redondeo: Number($("#bp-redondeo").value) || 0,
    categoria: $("#bp-categoria").value,
    tela: $("#bp-tela").value,
    marcarOferta: $("#bp-oferta").checked,
    preview
  };
}

async function runBulkPrice(preview) {
  const payload = getBulkPricePayload(preview);
  if (!Number.isFinite(payload.valor) || payload.valor === 0) {
    toast("Ingresá un porcentaje o monto distinto de 0 (ej: 10 o -15).", true);
    return;
  }
  const box = $("#bp-preview");
  try {
    const res = await callAdminApi("/api/bulk-price-update", payload);
    if (preview) {
      if (!res.variantesAfectadas) {
        box.innerHTML = `<p style="color:var(--muted);font-size:.85rem;">Ningún producto coincide con ese filtro.</p>`;
        $("#bp-apply-btn").disabled = true;
        return;
      }
      const rows = (res.ejemplos || [])
        .map((e) => `<li>${escHtml(e.producto)} (${escHtml(e.talle)}): ${fmt.format(e.anterior)} → <strong>${fmt.format(e.nuevo)}</strong></li>`)
        .join("");
      box.innerHTML = `
        <div style="background:var(--color-gray-50);padding:12px 14px;border-radius:10px;font-size:.85rem;margin-top:10px;">
          <strong>Se actualizarán ${res.productosAfectados} producto(s) (${res.variantesAfectadas} talles).</strong>
          <ul style="margin:6px 0 0 18px;padding:0;">${rows}</ul>
        </div>`;
      $("#bp-apply-btn").disabled = false;
    } else {
      if (res.products) state.products = res.products;
      box.innerHTML = "";
      $("#bp-apply-btn").disabled = true;
      $("#bp-valor").value = "";
      notifyRefresh("products");
      toast(`Precios actualizados en ${res.productosAfectados} producto(s) ✓`);
    }
  } catch (err) {
    toast(err.message || "Error al actualizar precios", true, true);
  }
}

export function initProductsEvents() {
  $("#new-product-btn").addEventListener("click", () => openProductModal(null));
  const searchEl = $("#prod-search");
  if (searchEl) searchEl.addEventListener("input", renderProductList);
  $$("[data-prod-filtro]").forEach((btn) =>
    btn.addEventListener("click", () => setProductQuickFilter(btn.getAttribute("data-prod-filtro")))
  );

  const previewBtn = $("#bp-preview-btn");
  const applyBtn = $("#bp-apply-btn");
  if (previewBtn) previewBtn.addEventListener("click", () => runBulkPrice(true));
  if (applyBtn) {
    applyBtn.addEventListener("click", () => {
      if (!confirm("¿Confirmás aplicar esta actualización masiva de precios?")) return;
      runBulkPrice(false);
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state.editing) closeProductModal();
  });
}
