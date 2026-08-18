const { uniformarStore, cargarBase, guardarBase, checkPassword, uid } = require("./_store.js");

// Registra una venta con uno o más ítems (carrito). Valida stock disponible,
// descuenta cada variante, deja un movimiento por ítem y guarda la venta
// con su ganancia estimada. Todo se calcula acá (servidor), nunca en el
// navegador, para que dos ventas cargadas casi al mismo tiempo no se pisen.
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
  if (!items.length) {
    return { statusCode: 400, body: JSON.stringify({ error: "La venta no tiene productos cargados" }) };
  }

  try {
    const store = uniformarStore();
    const { productos, movimientos, ventas, clientes } = await cargarBase(store);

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
      if (talleObj.stock < cantidad) {
        return { statusCode: 409, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ error: `Sin stock suficiente: ${prod.nombre} — ${color.nombre} — talle ${talleObj.talle} (quedan ${talleObj.stock})` }) };
      }
      const precioUnitario = item.precioUnitario != null && item.precioUnitario !== "" ? Number(item.precioUnitario) : Number(talleObj.precio) || 0;
      detalle.push({ prod, color, talleObj, cantidad, precioUnitario, costoUnitario: Number(prod.costo) || 0 });
    }

    // 2) Aplicar: descontar stock, armar movimientos y el registro de venta
    const fecha = new Date().toISOString();
    const ventaId = uid("v");
    let total = 0, costoTotal = 0;
    const itemsVenta = detalle.map((d) => {
      d.talleObj.stock -= d.cantidad;
      total += d.precioUnitario * d.cantidad;
      costoTotal += d.costoUnitario * d.cantidad;
      movimientos.push({
        id: uid("m"), fecha, tipo: "VENTA",
        productoId: d.prod.id, productoNombre: d.prod.nombre,
        color: d.color.nombre, talle: d.talleObj.talle,
        cantidad: -d.cantidad, motivo: "Venta", ventaId
      });
      return {
        productoId: d.prod.id, productoNombre: d.prod.nombre,
        color: d.color.nombre, talle: d.talleObj.talle,
        cantidad: d.cantidad, precioUnitario: d.precioUnitario, costoUnitario: d.costoUnitario
      };
    });

    const venta = {
      id: ventaId, fecha, items: itemsVenta, total, costoTotal, ganancia: total - costoTotal,
      formaPago: (body.formaPago || "").trim(), cliente: (body.clienteNombre || "").trim(), notas: (body.notas || "").trim()
    };

    // Vincular cliente existente por nombre (si lo hay). Si la venta es fiada
    // y el cliente no existe todavía, se crea solo y se le suma la deuda.
    const clienteNombre = (body.clienteNombre || "").trim();
    const esFiado = !!body.esFiado;
    let clienteVinculado = null;
    if (clienteNombre) {
      clienteVinculado = clientes.find((c) => (c.nombre || "").trim().toLowerCase() === clienteNombre.toLowerCase());
      if (!clienteVinculado && esFiado) {
        clienteVinculado = { id: uid("cli"), nombre: clienteNombre, telefono: "", direccion: "", notas: "", montoAdeudado: 0, creadoEn: fecha };
        clientes.push(clienteVinculado);
      }
    }
    if (esFiado) {
      if (!clienteVinculado) return err400("Para marcar una venta como fiado necesito el nombre del cliente.");
      clienteVinculado.montoAdeudado = (Number(clienteVinculado.montoAdeudado) || 0) + total;
    }
    venta.clienteId = clienteVinculado ? clienteVinculado.id : null;
    venta.esFiado = esFiado;
    ventas.push(venta);

    await guardarBase(store, { productos, movimientos, ventas, clientes });
    return { statusCode: 200, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ok: true, venta, clientes }) };
  } catch (e) {
    return { statusCode: 500, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ error: "No se pudo registrar la venta", detail: String((e && e.message) || e) }) };
  }

  function err400(msg) {
    return { statusCode: 400, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ error: msg }) };
  }
};
