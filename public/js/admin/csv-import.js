import { escHtml, escAttr, norm, uid } from "../shared/format.js";
import { $, $$, toast } from "../shared/ui.js";
import { state, saveAll, notifyRefresh } from "./state.js";

const importState = { headers: [], rows: [], mapping: {} };

const FIELD_DEFS = [
  { key: "nombre", label: "Nombre del producto", required: true, guess: ["nombre", "producto", "name", "title", "articulo"] },
  { key: "categoria", label: "Categoría", required: false, guess: ["categoria", "category", "rubro", "tipo"] },
  { key: "color", label: "Color", required: false, guess: ["color", "colour"] },
  { key: "tela", label: "Tela", required: false, guess: ["tela", "fabric", "material"] },
  { key: "talle", label: "Talle", required: true, guess: ["talle", "size", "talla"] },
  { key: "stock", label: "Stock", required: true, guess: ["stock", "cantidad", "existencia", "qty"] },
  { key: "precio", label: "Precio", required: true, guess: ["precio", "price", "importe"] },
  { key: "descripcion", label: "Descripción", required: false, guess: ["descripcion", "detalle", "description"] }
];

const COLOR_HEX = {
  negro: "#1A1A1A", blanco: "#FFFFFF", celeste: "#7EC8E3", azul: "#05396C",
  gris: "#9AA5B1", bordo: "#7A1F2B", verde: "#2E7D5B", rosa: "#E8A0C4",
  violeta: "#7B5EA7", turquesa: "#2FB6A8", amarillo: "#E8C547", naranja: "#E08A3C",
  rojo: "#C0392B", beige: "#D8C4AA", marino: "#0E2A4A"
};

function guessHex(nombreColor) {
  const n = norm(nombreColor);
  for (const k in COLOR_HEX) if (n.includes(k)) return COLOR_HEX[k];
  return "#05396C";
}

function parseCSV(text) {
  const rows = []; let row = []; let field = ""; let inQuotes = false;
  text = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') { inQuotes = false; }
      else { field += c; }
    } else if (c === '"') { inQuotes = true; }
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else { field += c; }
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

function renderImportPreview() {
  const m = importState.mapping;
  const missing = FIELD_DEFS.filter((f) => f.required && !m[f.key]);
  const box = $("#import-preview");
  if (missing.length) {
    box.innerHTML = `<p style="color:#c0392b;font-size:.85rem;">Falta indicar: ${escHtml(missing.map((f) => f.label).join(", "))}.</p>`;
    $("#import-confirm").disabled = true;
    return;
  }
  $("#import-confirm").disabled = false;
  const sample = importState.rows.slice(0, 5);
  box.innerHTML = `
    <p style="font-size:.82rem;color:var(--muted);margin:10px 0 6px;">Vista previa (primeras ${sample.length} de ${importState.rows.length} filas):</p>
    <div style="overflow-x:auto;">
      <table class="import-preview-table">
        <thead><tr>${FIELD_DEFS.map((f) => `<th>${escHtml(f.label)}</th>`).join("")}</tr></thead>
        <tbody>${sample.map((r) => `<tr>${FIELD_DEFS.map((f) => `<td>${escHtml(m[f.key] ? (r[m[f.key]] || "") : "")}</td>`).join("")}</tr>`).join("")}</tbody>
      </table>
    </div>`;
}

async function confirmImport() {
  const m = importState.mapping;
  const replace = $("#import-replace").checked;
  const grouped = new Map();

  // Detectar si un mismo nombre aparece con múltiples colores distintos en el CSV
  const coloresPorNombre = new Map();
  importState.rows.forEach((r) => {
    const nombre = (r[m.nombre] || "").trim();
    if (!nombre) return;
    const col = m.color ? (r[m.color] || "").trim() : "";
    if (!coloresPorNombre.has(nombre)) coloresPorNombre.set(nombre, new Set());
    if (col) coloresPorNombre.get(nombre).add(col);
  });

  importState.rows.forEach((r) => {
    const rawNombre = (r[m.nombre] || "").trim();
    if (!rawNombre) return;
    const colorNombre = m.color ? (r[m.color] || "").trim() : "";
    const multiColor = (coloresPorNombre.get(rawNombre)?.size || 0) > 1;
    const fullName = multiColor && colorNombre && !norm(rawNombre).includes(norm(colorNombre))
      ? `${rawNombre} (${colorNombre})`
      : rawNombre;
    const key = norm(fullName);

    const talle = (r[m.talle] || "").trim() || "Único";
    const stock = Number((r[m.stock] || "0").replace(/[^\d.-]/g, "")) || 0;
    const precio = Number((r[m.precio] || "0").replace(/[^\d.-]/g, "")) || 0;

    if (!grouped.has(key)) {
      grouped.set(key, {
        id: uid("p"),
        schemaVersion: 2,
        nombre: fullName,
        modeloBase: rawNombre,
        color: colorNombre,
        colorHex: guessHex(colorNombre || fullName),
        tela: m.tela ? (r[m.tela] || "").trim() : "",
        sku: "",
        costo: 0,
        categoria: m.categoria ? (r[m.categoria] || "").trim() : "",
        descripcion: m.descripcion ? (r[m.descripcion] || "").trim() : "",
        activo: true,
        destacado: false,
        imagenes: [],
        talles: []
      });
    }
    const prod = grouped.get(key);
    let t = prod.talles.find((tt) => tt.talle.toUpperCase() === talle.toUpperCase());
    if (!t) {
      t = { talle, stock: 0, precio, precioAnterior: 0 };
      prod.talles.push(t);
    }
    t.stock += stock;
    t.precio = precio || t.precio;
  });

  let nuevos = 0, reemplazados = 0;
  grouped.forEach((prod) => {
    const idx = state.products.findIndex((p) => norm(p.nombre) === norm(prod.nombre));
    if (idx >= 0 && replace) {
      prod.id = state.products[idx].id;
      prod.imagenes = state.products[idx].imagenes;
      prod.sku = state.products[idx].sku;
      prod.costo = state.products[idx].costo;
      state.products[idx] = prod;
      reemplazados++;
    } else {
      state.products.push(prod);
      nuevos++;
    }
  });

  notifyRefresh("products");
  $("#import-mapping").classList.add("hidden");
  $("#import-mapping").innerHTML = "";
  $("#import-file").value = "";
  await saveAll(`Importación lista: ${nuevos} producto(s) nuevo(s), ${reemplazados} reemplazado(s) ✓`);
}

function renderImportMapping() {
  const cont = $("#import-mapping");
  cont.classList.remove("hidden");
  const options = (sel) =>
    `<option value="">(ninguna)</option>` +
    importState.headers.map((h) => `<option value="${escAttr(h)}" ${importState.mapping[sel] === h ? "selected" : ""}>${escHtml(h)}</option>`).join("");

  cont.innerHTML = `
    <h3 style="font-size:1rem;margin:18px 0 12px;">¿Qué columna es cada dato?</h3>
    ${FIELD_DEFS.map(
      (f) => `
      <div class="mapping-row">
        <label style="font-weight:600;font-size:.85rem;">${escHtml(f.label)}${f.required ? " *" : ""}</label>
        <select data-map="${escAttr(f.key)}">${options(f.key)}</select>
      </div>`
    ).join("")}
    <label style="display:flex;gap:8px;align-items:center;font-size:.85rem;color:var(--muted);margin:14px 0;">
      <input type="checkbox" id="import-replace"> Si ya existe un producto con el mismo nombre, reemplazarlo en vez de duplicarlo (conservando fotos)
    </label>
    <div id="import-preview"></div>
    <div style="display:flex;gap:10px;margin-top:14px;">
      <button class="btn btn-navy btn-sm" id="import-confirm" type="button">Importar</button>
      <button class="btn btn-outline btn-sm" id="import-cancel" type="button">Cancelar</button>
    </div>`;

  $$("[data-map]", cont).forEach((sel) =>
    sel.addEventListener("change", () => {
      importState.mapping[sel.getAttribute("data-map")] = sel.value;
      renderImportPreview();
    })
  );
  $("#import-cancel").addEventListener("click", () => {
    cont.classList.add("hidden");
    cont.innerHTML = "";
    $("#import-file").value = "";
  });
  $("#import-confirm").addEventListener("click", confirmImport);
  renderImportPreview();
}

export function initCsvImportEvents() {
  $("#import-file").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseCSV(String(reader.result));
      if (parsed.length < 2) { toast("El archivo no tiene filas de datos.", true); return; }
      importState.headers = parsed[0].map((h) => h.trim());
      importState.rows = parsed.slice(1).map((r) => {
        const o = {};
        importState.headers.forEach((h, i) => { o[h] = (r[i] || "").trim(); });
        return o;
      });
      importState.mapping = {};
      FIELD_DEFS.forEach((f) => {
        const found = importState.headers.find((h) =>
          f.guess.some((g) => h.toLowerCase().replace(/[^a-z]/g, "").includes(g))
        );
        importState.mapping[f.key] = found || "";
      });
      renderImportMapping();
      toast(`Archivo leído: ${importState.rows.length} fila(s). Revisá el mapeo de columnas.`);
    };
    reader.readAsText(file, "UTF-8");
  });
}
