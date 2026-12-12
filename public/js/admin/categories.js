import { escAttr } from "../shared/format.js";
import { $, $$, toast } from "../shared/ui.js";
import { state, callAdminApi } from "./state.js";

async function guardarCategorias() {
  try {
    await callAdminApi("/api/guardar-categorias", { categorias: state.categorias });
    renderCategoriasPanel();
    toast("Categorías guardadas ✓");
  } catch (err) {
    toast(err.message || "No se pudieron guardar las categorías", true, true);
  }
}

export function renderCategoriasPanel() {
  const cont = $("#categorias-list-panel");
  if (!state.categorias.length) {
    cont.innerHTML =
      `<p style="color:var(--muted);">No configuraste categorías todavía — la tienda va a mostrar automáticamente las que uses en tus productos, sin orden particular. Agregá alguna acá si querés controlar el orden y ocultar algunas.</p>` +
      `<button class="btn btn-navy btn-sm" id="cat-save-btn" type="button" style="margin-top:10px;display:none;">Guardar categorías</button>`;
    return;
  }
  cont.innerHTML = `<div id="cat-rows">${state.categorias
    .map(
      (c, i) => `
    <div class="product-row" data-catrow="${i}">
      <div style="display:flex;flex-direction:column;gap:2px;">
        <button class="btn btn-outline btn-sm" style="padding:2px 8px;" data-catup="${i}" type="button" ${i === 0 ? "disabled" : ""}>▲</button>
        <button class="btn btn-outline btn-sm" style="padding:2px 8px;" data-catdown="${i}" type="button" ${i === state.categorias.length - 1 ? "disabled" : ""}>▼</button>
      </div>
      <input class="cat-nombre" value="${escAttr(c.nombre || "")}" placeholder="Nombre de la categoría" style="flex:1;">
      <label style="display:flex;gap:6px;align-items:center;font-size:.85rem;"><input type="checkbox" class="cat-activo" ${c.activo !== false ? "checked" : ""}> Visible</label>
      <button class="btn btn-danger btn-sm" data-rmcat="${i}" type="button">Eliminar</button>
    </div>`
    )
    .join("")}</div>
    <button class="btn btn-navy btn-sm" id="cat-save-btn" type="button" style="margin-top:12px;">Guardar categorías</button>`;

  $$("[data-rmcat]", cont).forEach((b) =>
    b.addEventListener("click", () => {
      state.categorias.splice(+b.getAttribute("data-rmcat"), 1);
      guardarCategorias();
    })
  );
  $$("[data-catup]", cont).forEach((b) =>
    b.addEventListener("click", () => {
      const i = +b.getAttribute("data-catup");
      [state.categorias[i - 1], state.categorias[i]] = [state.categorias[i], state.categorias[i - 1]];
      guardarCategorias();
    })
  );
  $$("[data-catdown]", cont).forEach((b) =>
    b.addEventListener("click", () => {
      const i = +b.getAttribute("data-catdown");
      [state.categorias[i + 1], state.categorias[i]] = [state.categorias[i], state.categorias[i + 1]];
      guardarCategorias();
    })
  );
  $("#cat-save-btn").addEventListener("click", () => {
    $$("[data-catrow]", cont).forEach((row, i) => {
      if (!state.categorias[i]) return;
      state.categorias[i].nombre = $(".cat-nombre", row).value.trim();
      state.categorias[i].activo = $(".cat-activo", row).checked;
    });
    guardarCategorias();
  });
}

export function initCategoriesEvents() {
  $("#cat-new-btn").addEventListener("click", () => {
    state.categorias.push({ nombre: "", activo: true });
    renderCategoriasPanel();
  });
}
