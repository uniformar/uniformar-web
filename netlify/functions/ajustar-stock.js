const { uniformarStore, cargarBase, guardarBase, checkPassword, uid } = require("./_store.js");

// Cambia el stock de UNA variante (color+talle) a un valor puntual, dejando
// siempre un movimiento con motivo. Se usa para compras a proveedor, para
// corregir un error, o para dar de baja una prenda dañada. El stock nunca
// cambia sin que quede este registro.
exports.handler = async function (event) {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method not allowed" };
  }
  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch (e) {
    return { statusCode: 400, body: JSON.stringify({ error: "JSON inválido" }) };
  }

  const auth = checkPassword(body);
  if (!auth.ok) return { statusCode: auth.status, body: JSON.stringify({ error: auth.error }) };

  const { productoId, colorNombre, talle, nuevoStock, motivo, tipo, costoUnitario } = body;
  if (!productoId || !colorNombre || !talle || nuevoStock === undefined || nuevoStock === null || nuevoStock === "") {
    return { statusCode: 400, body: JSON.stringify({ error: "Faltan datos para el ajuste" }) };
  }

  try {
    const store = uniformarStore();
    const { productos, movimientos } = await cargarBase(store);
    const prod = productos.find((p) => p.id === productoId);
    if (!prod) return err(404, "Producto no encontrado");
    const color = (prod.colores || []).find((c) => c.nombre === colorNombre);
    if (!color) return err(404, "Color no encontrado");
    const talleObj = (color.talles || []).find((t) => t.talle === talle);
    if (!talleObj) return err(404, "Talle no encontrado");

    const anterior = Number(talleObj.stock) || 0;
    const nuevo = Number(nuevoStock);
    if (!Number.isFinite(nuevo) || nuevo < 0) return err(400, "El stock nuevo no es válido");
    const diff = nuevo - anterior;
    talleObj.stock = nuevo;

    // Si fue una compra, además de subir el stock actualizamos el costo del producto
    if (tipo === "COMPRA" && costoUnitario !== undefined && costoUnitario !== "" && Number(costoUnitario) >= 0) {
      prod.costo = Number(costoUnitario);
    }

    movimientos.push({
      id: uid("m"), fecha: new Date().toISOString(),
      tipo: tipo === "COMPRA" ? "COMPRA" : (diff >= 0 ? "AJUSTE_POSITIVO" : "AJUSTE_NEGATIVO"),
      productoId: prod.id, productoNombre: prod.nombre, color: colorNombre, talle,
      cantidad: diff, motivo: (motivo || "").trim() || (tipo === "COMPRA" ? "Compra a proveedor" : "Ajuste manual"),
      costoUnitario: tipo === "COMPRA" ? (Number(costoUnitario) || Number(prod.costo) || 0) : undefined
    });

    await guardarBase(store, { productos, movimientos });
    return { statusCode: 200, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ok: true, stock: nuevo }) };
  } catch (e) {
    return { statusCode: 500, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ error: "No se pudo ajustar el stock", detail: String((e && e.message) || e) }) };
  }

  function err(status, msg) {
    return { statusCode: status, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ error: msg }) };
  }
};
