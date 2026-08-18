const { uniformarStore, cargarBase, guardarBase, checkPassword, uid } = require("./_store.js");

// Registra una compra a proveedor con uno o más ítems. Sube el stock de cada
// variante, actualiza el costo vigente del producto, deja un movimiento tipo
// COMPRA por ítem, y guarda la compra con su proveedor (si el proveedor es
// nuevo, se crea solo). Igual que la venta, todo se calcula acá para que dos
// compras cargadas casi al mismo tiempo no se pisen.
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

  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) return err400("La compra no tiene productos cargados");
  const proveedorNombre = (body.proveedorNombre || "").trim();
  if (!proveedorNombre) return err400("Falta el nombre del proveedor");

  try {
    const store = uniformarStore();
    const { productos, movimientos, compras, proveedores } = await cargarBase(store);

    // 1) Validar todo antes de tocar nada
    const detalle = [];
    for (const item of items) {
      const prod = productos.find((p) => p.id === item.productoId);
      if (!prod) return err400(`No encontré ese producto (puede que lo hayas borrado).`);
      const color = (prod.colores || []).find((c) => c.nombre === item.colorNombre);
      if (!color) return err400(`"${prod.nombre}": no encontré el color "${item.colorNombre}".`);
      const talleObj = (color.talles || []).find((t) => t.talle === item.talle);
      if (!talleObj) return err400(`"${prod.nombre}" ${color.nombre}: no encontré el talle "${item.talle}".`);
      const cantidad = Number(item.cantidad) || 0;
      if (cantidad <= 0) return err400(`Cantidad inválida para "${prod.nombre}".`);
      const costoUnitario = Number(item.costoUnitario) || 0;
      if (costoUnitario < 0) return err400(`Costo inválido para "${prod.nombre}".`);
      detalle.push({ prod, color, talleObj, cantidad, costoUnitario });
    }

    // 2) Aplicar: subir stock, actualizar costo, armar movimientos y la compra
    const fecha = body.fecha ? new Date(body.fecha).toISOString() : new Date().toISOString();
    const compraId = uid("c");
    let total = 0;
    const itemsCompra = detalle.map((d) => {
      d.talleObj.stock += d.cantidad;
      d.prod.costo = d.costoUnitario; // el costo del producto queda en el último precio de compra
      total += d.costoUnitario * d.cantidad;
      movimientos.push({
        id: uid("m"), fecha, tipo: "COMPRA",
        productoId: d.prod.id, productoNombre: d.prod.nombre,
        color: d.color.nombre, talle: d.talleObj.talle,
        cantidad: d.cantidad, costoUnitario: d.costoUnitario,
        motivo: "Compra a " + proveedorNombre, compraId
      });
      return {
        productoId: d.prod.id, productoNombre: d.prod.nombre,
        color: d.color.nombre, talle: d.talleObj.talle,
        cantidad: d.cantidad, costoUnitario: d.costoUnitario
      };
    });

    let proveedor = proveedores.find((p) => p.nombre.trim().toLowerCase() === proveedorNombre.toLowerCase());
    if (!proveedor) {
      proveedor = { id: uid("prov"), nombre: proveedorNombre, telefono: (body.proveedorTelefono || "").trim(), notas: "", creadoEn: fecha };
      proveedores.push(proveedor);
    }

    const compra = {
      id: compraId, fecha, proveedorId: proveedor.id, proveedorNombre: proveedor.nombre,
      items: itemsCompra, total, notas: (body.notas || "").trim()
    };
    compras.push(compra);

    await guardarBase(store, { productos, movimientos, compras, proveedores });
    return { statusCode: 200, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ok: true, compra, proveedores }) };
  } catch (e) {
    return { statusCode: 500, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ error: "No se pudo registrar la compra", detail: String((e && e.message) || e) }) };
  }

  function err400(msg) {
    return { statusCode: 400, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ error: msg }) };
  }
};
