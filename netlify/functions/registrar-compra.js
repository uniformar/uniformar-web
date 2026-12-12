const {
  uniformarStore,
  cargarBase,
  guardarBase,
  checkPassword,
  buscarProductoParaItem,
  ordenarTallesObjs,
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

  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) return err(400, "La compra no tiene productos cargados");
  const proveedorNombre = (body.proveedorNombre || "").trim();
  if (!proveedorNombre) return err(400, "Falta el nombre del proveedor");

  try {
    const store = uniformarStore();
    const { productos, movimientos, compras, proveedores } = await cargarBase(store);

    const detalle = [];
    for (const item of items) {
      const prod = buscarProductoParaItem(productos, {
        productoId: item.productoId,
        color: item.colorNombre || item.color
      });
      if (!prod) return err(400, "No encontré ese producto (puede que lo hayas borrado).");
      const talleStr = String(item.talle || "").trim();
      if (!talleStr) return err(400, `Falta el talle para "${prod.nombre}".`);
      let talleObj = (prod.talles || []).find((t) => String(t.talle).toUpperCase() === talleStr.toUpperCase());
      if (!talleObj) {
        // Si compraste un talle que todavía no estaba creado, lo agrega con el precio de referencia del producto
        const precioRef = (prod.talles && prod.talles[0] && prod.talles[0].precio) || 0;
        talleObj = { talle: talleStr, stock: 0, precio: precioRef, precioAnterior: 0 };
        prod.talles.push(talleObj);
        prod.talles = ordenarTallesObjs(prod.talles);
      }
      const cantidad = Number(item.cantidad) || 0;
      if (cantidad <= 0) return err(400, `Cantidad inválida para "${prod.nombre}".`);
      const costoUnitario = Number(item.costoUnitario) || 0;
      if (costoUnitario < 0) return err(400, `Costo inválido para "${prod.nombre}".`);
      detalle.push({ prod, talleObj, cantidad, costoUnitario });
    }

    const fecha = body.fecha ? new Date(body.fecha).toISOString() : new Date().toISOString();
    const now = new Date().toISOString();
    const compraId = uid("c");
    let total = 0;

    const itemsCompra = detalle.map((d) => {
      d.talleObj.stock += d.cantidad;
      d.prod.costo = d.costoUnitario;
      d.prod.updatedAt = now;
      total += d.costoUnitario * d.cantidad;
      movimientos.push({
        id: uid("m"),
        fecha,
        tipo: "COMPRA",
        productoId: d.prod.id,
        productoNombre: d.prod.nombre,
        color: d.prod.color || "",
        talle: d.talleObj.talle,
        cantidad: d.cantidad,
        costoUnitario: d.costoUnitario,
        motivo: "Compra a " + proveedorNombre,
        compraId
      });
      return {
        productoId: d.prod.id,
        productoNombre: d.prod.nombre,
        color: d.prod.color || "",
        talle: d.talleObj.talle,
        cantidad: d.cantidad,
        costoUnitario: d.costoUnitario
      };
    });

    let proveedor = proveedores.find(
      (p) => p.nombre.trim().toLowerCase() === proveedorNombre.toLowerCase()
    );
    if (!proveedor) {
      proveedor = {
        id: uid("prov"),
        nombre: proveedorNombre,
        telefono: (body.proveedorTelefono || "").trim(),
        notas: "",
        creadoEn: fecha
      };
      proveedores.push(proveedor);
    }

    const compra = {
      id: compraId,
      fecha,
      proveedorId: proveedor.id,
      proveedorNombre: proveedor.nombre,
      items: itemsCompra,
      total,
      notas: (body.notas || "").trim()
    };
    compras.push(compra);

    await guardarBase(store, { productos, movimientos, compras, proveedores });
    return json(200, { ok: true, compra, proveedores });
  } catch (e) {
    return err(500, "No se pudo registrar la compra", e && e.message);
  }
};
