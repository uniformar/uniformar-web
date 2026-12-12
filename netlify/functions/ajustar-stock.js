const {
  uniformarStore,
  cargarBase,
  guardarBase,
  checkPassword,
  buscarProductoParaItem,
  uid
} = require("./_store.js");
const { json, err, parseBody, requireMethod } = require("./_http.js");

exports.handler = async function (event) {
  const badMethod = requireMethod(event, "POST");
  if (badMethod) return badMethod;

  const parsed = parseBody(event);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;

  const auth = checkPassword(body);
  if (!auth.ok) return err(auth.status, auth.error);

  const { productoId, colorNombre, talle, nuevoStock, delta, motivo, tipo, costoUnitario } = body;
  const tieneNuevo = nuevoStock !== undefined && nuevoStock !== null && nuevoStock !== "";
  const tieneDelta = delta !== undefined && delta !== null && delta !== "";
  if (!productoId || !talle || (!tieneNuevo && !tieneDelta)) {
    return err(400, "Faltan datos para el ajuste");
  }

  try {
    const store = uniformarStore();
    const { productos, movimientos } = await cargarBase(store);

    const prod = buscarProductoParaItem(productos, { productoId, color: colorNombre });
    if (!prod) return err(404, "Producto no encontrado");
    const talleObj = (prod.talles || []).find(
      (t) => String(t.talle).toUpperCase() === String(talle).toUpperCase()
    );
    if (!talleObj) return err(404, "Talle no encontrado");

    const anterior = Number(talleObj.stock) || 0;
    const nuevo = tieneNuevo ? Number(nuevoStock) : anterior + Number(delta);
    if (!Number.isFinite(nuevo) || nuevo < 0) {
      return err(400, "El stock resultante no puede ser negativo");
    }
    const diff = nuevo - anterior;
    const now = new Date().toISOString();
    talleObj.stock = nuevo;
    prod.updatedAt = now;

    if (tipo === "COMPRA" && costoUnitario !== undefined && costoUnitario !== "" && Number(costoUnitario) >= 0) {
      prod.costo = Number(costoUnitario);
    }

    const mov = {
      id: uid("m"),
      fecha: now,
      tipo: tipo === "COMPRA" ? "COMPRA" : (diff >= 0 ? "AJUSTE_POSITIVO" : "AJUSTE_NEGATIVO"),
      productoId: prod.id,
      productoNombre: prod.nombre,
      color: prod.color || "",
      talle: talleObj.talle,
      cantidad: diff,
      motivo: (motivo || "").trim() || (tipo === "COMPRA" ? "Compra a proveedor" : "Ajuste manual"),
      costoUnitario: tipo === "COMPRA" ? (Number(costoUnitario) || Number(prod.costo) || 0) : undefined
    };
    movimientos.push(mov);

    await guardarBase(store, { productos, movimientos });
    return json(200, { ok: true, stock: nuevo, movimiento: mov });
  } catch (e) {
    return err(500, "No se pudo ajustar el stock", e && e.message);
  }
};
