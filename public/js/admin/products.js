import { fmt, escHtml, escAttr, uid } from "../shared/format.js";
import { $, $$, toast } from "../shared/ui.js";
import { totalStock } from "../shared/stock.js";
import { state, saveAll, notifyRefresh } from "./state.js";
import { uploadImageFile } from "./media.js";

function blankProduct() {
  return {
    id: uid("p"),
    nombre: "",
    sku: "",
    categoria: "Ambo",
    costo: "",
    descripcion: "",
    activo: true,
    destacado: false,
    imagenes: [],
    colores: []
  };
}

export function renderProductList() {
  $("#count-tag").textContent = `(${state.products.length})`;
  const list = $("#product-list");
  if (!state.products.length) {
    list.innerHTML = `<p style="color:var(--muted);">Todavía no cargaste productos. Tocá "+ Nuevo producto" para empezar.</p>`;
    return;
  }
  list.innerHTML = state.products
    .map(
      (p, i) => `
    <div class="product-row">
      <div style="display:flex;flex-direction:column;gap:2px;">
        <button class="btn btn-outline btn-sm" style="padding:2px 8px;" data-moveup="${i}" type="button" ${i === 0 ? "disabled" : ""}>▲</button>
        <button class="btn btn-outline btn-sm" style="padding:2px 8px;" data-movedown="${i}" type="button" ${i === state.products.length - 1 ? "disabled" : ""}>▼</button>
      </div>
      ${p.imagenes && p.imagenes[0] ? `<img src="${escAttr(p.imagenes[0])}" loading="lazy" alt="">` : `<div style="width:52px;height:52px;border-radius:8px;background:var(--arena);"></div>`}
      <div style="flex:1;">
        <span class="pname">${escHtml(p.nombre || "(sin nombre)")}</span>${p.activo === false ? '<span class="tag-off">Oculto</span>' : ""}
        <div class="pmeta">${p.sku ? escHtml(p.sku) + " · " : ""}${escHtml(p.categoria || "—")} · Stock total: ${totalStock(p)} · ${(p.colores || []).length} color(es)${p.costo ? " · Costo: " + fmt.format(p.costo) : ""}</div>
      </div>
      <button class="btn btn-outline btn-sm" data-edit="${escAttr(p.id)}" type="button">Editar</button>
      <button class="btn btn-danger btn-sm" data-del="${escAttr(p.id)}" type="button">Eliminar</button>
    </div>`
    )
    .join("");
  $$("[data-edit]", list).forEach((b) => b.addEventListener("click", () => openProductModal(b.getAttribute("data-edit"))));
  $$("[data-del]", list).forEach((b) => b.addEventListener("click", () => deleteProduct(b.getAttribute("data-del"))));
  $$("[data-moveup]", list).forEach((b) => b.addEventListener("click", () => moveProduct(+b.getAttribute("data-moveup"), -1)));
  $$("[data-movedown]", list).forEach((b) => b.addEventListener("click", () => moveProduct(+b.getAttribute("data-movedown"), 1)));
}

function moveProduct(index, dir) {
  const j = index + dir;
  if (j < 0 || j >= state.products.length) return;
  [state.products[index], state.products[j]] = [state.products[j], state.products[index]];
  renderProductList();
  saveAll("Orden actualizado ✓");
}

function deleteProduct(id) {
  const p = state.products.find((x) => x.id === id);
  if (!p) return;
  if (!confirm(`¿Eliminar "${p.nombre}"? Esta acción no se puede deshacer.`)) return;
  state.products = state.products.filter((x) => x.id !== id);
  notifyRefresh("products");
  saveAll("Producto eliminado ✓");
}

function openProductModal(id) {
  state.editing = id
    ? JSON.parse(JSON.stringify(state.products.find((p) => p.id === id)))
    : blankProduct();
  renderProductModal();
}

export function closeProductModal() {
  $("#modal-root").innerHTML = "";
  state.editing = null;
}

function syncFieldsToEditing() {
  const p = state.editing;
  if (!p) return;
  const nombreEl = $("#p-nombre"), skuEl = $("#p-sku"), catEl = $("#p-categoria"),
    costoEl = $("#p-costo"), descEl = $("#p-desc"), activoEl = $("#p-activo"), destEl = $("#p-destacado");
  if (nombreEl) p.nombre = nombreEl.value;
  if (skuEl) p.sku = skuEl.value;
  if (catEl) p.categoria = catEl.value;
  if (costoEl) p.costo = costoEl.value;
  if (descEl) p.descripcion = descEl.value;
  if (activoEl) p.activo = activoEl.checked;
  if (destEl) p.destacado = destEl.checked;
  $$(".color-block").forEach((block, ci) => {
    if (!p.colores[ci]) return;
    const nombreC = $(".c-nombre", block), hexC = $(".c-hex", block);
    if (nombreC) p.colores[ci].nombre = nombreC.value;
    if (hexC) p.colores[ci].hex = hexC.value;
    $$(".talle-row", block).forEach((row, ti) => {
      if (!p.colores[ci].talles[ti]) return;
      const tt = $(".t-talle", row), ts = $(".t-stock", row), tp = $(".t-precio", row);
      if (tt) p.colores[ci].talles[ti].talle = tt.value;
      if (ts) p.colores[ci].talles[ti].stock = ts.value;
      if (tp) p.colores[ci].talles[ti].precio = tp.value;
    });
  });
}

function saveProductFromModal() {
  const p = state.editing;
  p.nombre = $("#p-nombre").value.trim();
  p.sku = $("#p-sku").value.trim();
  p.categoria = $("#p-categoria").value.trim();
  p.costo = Number($("#p-costo").value) || 0;
  p.descripcion = $("#p-desc").value.trim();
  p.activo = $("#p-activo").checked;
  p.destacado = $("#p-destacado").checked;

  if (!p.nombre) { toast("Ponele un nombre al producto", true); return; }

  p.colores = $$(".color-block")
    .map((block) => {
      const nombre = $(".c-nombre", block).value.trim();
      const hex = $(".c-hex", block).value;
      const talles = $$(".talle-row", block)
        .map((row) => ({
          talle: $(".t-talle", row).value.trim(),
          stock: Number($(".t-stock", row).value) || 0,
          precio: Number($(".t-precio", row).value) || 0
        }))
        .filter((t) => t.talle);
      return { nombre, hex, talles };
    })
    .filter((c) => c.nombre);

  const idx = state.products.findIndex((x) => x.id === p.id);
  if (idx >= 0) state.products[idx] = p;
  else state.products.push(p);

  closeProductModal();
  notifyRefresh("products");
  saveAll("Producto guardado ✓");
}

function renderProductModal() {
  const p = state.editing;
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

  const coloresHtml = (p.colores || [])
    .map(
      (c, ci) => `
    <div class="color-block" data-color-idx="${ci}">
      <div class="color-head">
        <div class="field" style="flex:1;margin:0;"><label>Nombre del color</label><input class="c-nombre" value="${escAttr(c.nombre || "")}" placeholder="Ej: Celeste"></div>
        <div class="field" style="width:90px;margin:0;"><label>Muestra</label><input type="color" class="c-hex" value="${escAttr(c.hex || "#05396C")}" style="padding:4px;height:42px;"></div>
        <button class="btn btn-danger btn-sm" data-rmcolor="${ci}" type="button">Quitar color</button>
      </div>
      <div class="talles-wrap">
        ${(c.talles || [])
          .map(
            (t, ti) => `
          <div class="talle-row" data-talle-idx="${ti}">
            <input class="t-talle" list="talles-list" placeholder="Talle" value="${escAttr(t.talle || "")}">
            <input class="t-stock" type="number" min="0" placeholder="Stock" value="${escAttr(t.stock ?? "")}">
            <input class="t-precio" type="number" min="0" placeholder="Precio $" value="${escAttr(t.precio ?? "")}">
            <button class="btn btn-danger btn-sm" data-rmtalle="${ti}" type="button">✕</button>
          </div>`
          )
          .join("")}
      </div>
      <button class="btn btn-outline btn-sm" data-addtalle="${ci}" type="button" style="margin-top:6px;">+ Agregar talle</button>
    </div>`
    )
    .join("");

  const catOptions = (state.categorias.length
    ? state.categorias.map((c) => c.nombre)
    : ["Ambo", "Chaqueta", "Pantalón", "Set", "Accesorios"]
  )
    .map((n) => `<option>${escHtml(n)}</option>`)
    .join("");

  $("#modal-root").innerHTML = `
  <div class="modal-overlay" id="p-overlay">
    <div class="modal" style="grid-template-columns:1fr;max-width:720px;">
      <button class="modal-close" id="p-close" type="button">✕</button>
      <div class="modal-body" style="padding:30px;">
        <h2 style="margin-bottom:6px;">${p.id && state.products.some((x) => x.id === p.id) ? "Editar producto" : "Nuevo producto"}</h2>
        <div class="row-2">
          <div class="field"><label>Nombre</label><input id="p-nombre" value="${escAttr(p.nombre || "")}" placeholder="Ej: Ambo Clásico"></div>
          <div class="field"><label>SKU / código (opcional)</label><input id="p-sku" value="${escAttr(p.sku || "")}" placeholder="Ej: AMB-001"></div>
        </div>
        <div class="row-3">
          <div class="field"><label>Categoría</label><input id="p-categoria" list="cats-list" value="${escAttr(p.categoria || "")}" placeholder="Ambo, Chaqueta, Pantalón…"><datalist id="cats-list">${catOptions}</datalist></div>
          <div class="field"><label>Costo (opcional)</label><input id="p-costo" type="number" min="0" value="${escAttr(p.costo || "")}" placeholder="$"></div>
          <div class="field" style="align-self:end;">
            <label style="display:flex;gap:6px;align-items:center;"><input type="checkbox" id="p-activo" ${p.activo !== false ? "checked" : ""}> Visible en la tienda</label>
            <label style="display:flex;gap:6px;align-items:center;margin-top:6px;"><input type="checkbox" id="p-destacado" ${p.destacado ? "checked" : ""}> Destacado</label>
          </div>
        </div>
        <div class="field"><label>Descripción</label><textarea id="p-desc" placeholder="Tela, calce, detalles...">${escHtml(p.descripcion || "")}</textarea></div>

        <div class="field">
          <label>Fotos <span style="font-weight:400;color:var(--muted);">(la primera es la portada — se suben optimizadas)</span></label>
          <div class="imgs-grid" id="imgs-grid">${imgsHtml}</div>
          <label class="upload-box" id="p-upload-label">📷 Subir foto(s)<input type="file" id="p-img-input" accept="image/*" multiple style="display:none;"></label>
        </div>

        <div class="field">
          <label>Colores, talles, stock y precio <span style="font-weight:400;color:var(--muted);">(el stock inicial se carga acá; los cambios posteriores mejor hacerlos desde "Stock" para que quede el motivo registrado)</span></label>
          <datalist id="talles-list"><option>XS</option><option>S</option><option>M</option><option>L</option><option>XL</option><option>XXL</option></datalist>
          <div id="colores-wrap">${coloresHtml}</div>
          <button class="btn btn-outline btn-sm" id="add-color-btn" type="button" style="margin-top:8px;">+ Agregar color</button>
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

  $("#add-color-btn").addEventListener("click", () => {
    syncFieldsToEditing();
    p.colores.push({ nombre: "", hex: "#05396C", talles: [{ talle: "", stock: "", precio: "" }] });
    renderProductModal();
  });
  $$("[data-rmcolor]").forEach((b) =>
    b.addEventListener("click", () => {
      syncFieldsToEditing();
      p.colores.splice(+b.getAttribute("data-rmcolor"), 1);
      renderProductModal();
    })
  );
  $$("[data-addtalle]").forEach((b) =>
    b.addEventListener("click", () => {
      syncFieldsToEditing();
      p.colores[+b.getAttribute("data-addtalle")].talles.push({ talle: "", stock: "", precio: "" });
      renderProductModal();
    })
  );
  $$(".color-block").forEach((block) => {
    const ci = +block.getAttribute("data-color-idx");
    $$("[data-rmtalle]", block).forEach((b) =>
      b.addEventListener("click", () => {
        syncFieldsToEditing();
        p.colores[ci].talles.splice(+b.getAttribute("data-rmtalle"), 1);
        renderProductModal();
      })
    );
  });

  $("#p-save").addEventListener("click", saveProductFromModal);
}

export function initProductsEvents() {
  $("#new-product-btn").addEventListener("click", () => openProductModal(null));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state.editing) closeProductModal();
  });
}
