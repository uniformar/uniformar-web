const { uniformarStore, cargarBase, guardarBase, checkPassword } = require("./_store.js");
const { json, err, parseBody, requireMethod } = require("./_http.js");

function norm(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

function redondear(valor, paso) {
  const v = Math.max(0, Math.round(valor));
  if (!paso || paso <= 1) return v;
  return Math.round(v / paso) * paso;
}

// Actualiza precios en lote por porcentaje o monto fijo, filtrado opcionalmente
// por categoría o tela, con redondeo configurable y soporte de vista previa (preview: true).
exports.handler = async function (event) {
  const badMethod = requireMethod(event, "POST");
  if (badMethod) return badMethod;

  const parsed = parseBody(event);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;

  const auth = checkPassword(body);
  if (!auth.ok) return err(auth.status, auth.error);

  const modo = body.modo === "fijo" ? "fijo" : "porcentaje";
  const valor = Number(body.valor);
  if (!Number.isFinite(valor) || valor === 0) {
    return err(400, "Ingresá un porcentaje o monto distinto de 0");
  }
  const redondeo = Math.max(0, Number(body.redondeo) || 0);
  const categoria = norm(body.categoria);
  const tela = norm(body.tela);
  const marcarOferta = !!body.marcarOferta;
  const limpiarOferta = !!body.limpiarOferta;
  const preview = !!body.preview;

  try {
    const store = uniformarStore();
    const { productos } = await cargarBase(store);
    const now = new Date().toISOString();

    let productosAfectados = 0;
    let variantesAfectadas = 0;
    const ejemplos = [];

    for (const p of productos) {
      if (categoria && norm(p.categoria) !== categoria) continue;
      if (tela && norm(p.tela) !== tela) continue;

      let tocoProducto = false;
      for (const t of p.talles || []) {
        const anterior = Number(t.precio) || 0;
        if (anterior <= 0) continue;
        const calculado = modo === "porcentaje"
          ? anterior * (1 + valor / 100)
          : anterior + valor;
        const nuevo = redondear(calculado, redondeo);
        if (nuevo === anterior && !limpiarOferta) continue;

        if (ejemplos.length < 8) {
          ejemplos.push({
            producto: p.nombre,
            talle: t.talle,
            anterior,
            nuevo
          });
        }
        if (!preview) {
          if (marcarOferta && nuevo < anterior) {
            t.precioAnterior = t.precioAnterior > anterior ? t.precioAnterior : anterior;
          } else if (limpiarOferta || nuevo >= (t.precioAnterior || 0)) {
            t.precioAnterior = 0;
          }
          t.precio = nuevo;
        }
        variantesAfectadas++;
        tocoProducto = true;
      }

      if (tocoProducto) {
        productosAfectados++;
        if (!preview) p.updatedAt = now;
      }
    }

    if (!preview && variantesAfectadas > 0) {
      await guardarBase(store, { productos });
    }

    return json(200, {
      ok: true,
      preview,
      productosAfectados,
      variantesAfectadas,
      ejemplos,
      products: preview ? undefined : productos
    });
  } catch (e) {
    return err(500, "No se pudieron actualizar los precios", e && e.message);
  }
};
