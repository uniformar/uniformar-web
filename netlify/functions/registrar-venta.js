const {
  uniformarStore,
  cargarBase,
  guardarBase,
  checkPassword,
  buscarProductoParaItem,
  uid
} = require("./_store.js");
const { json, err, parseBody, requireMethod } = require("./_http.js");

// Registra una venta con uno o más ítems (esquema v2: producto -> talles directos).
exports.handler = async function (event) {
  const badMethod = requireMethod(event, "POST");
  if (badMethod) return badMethod;

  const parsed = parseBody(event);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;

  const auth = checkPassword(body);
  if (!auth.ok) return err(auth.status, auth.error);

  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) return err(400, "La venta no tiene productos cargados");

  try {
    const store = uniformarStore();
    const { productos, movimientos, ventas, clientes } = await cargarBase(store);

    // 1) Validar todo antes de descontar
    const detalle = [];
    const pedidosPorVariante = new Map();

    for (const item of items) {
      const prod = buscarProductoParaItem(productos, {
        productoId: item.productoId,
        color: item.colorNombre || item.color
      });
      if (!prod) return err(400, "No encontré ese producto (puede que lo hayas borrado).");
      const talleObj = (prod.talles || []).find(
        (t) => String(t.talle).toUpperCase() === String(item.talle || "").toUpperCase()
      );
      if (!talleObj) return err(400, `"${prod.nombre}": no encontré el talle "${item.talle}".`);
      const cantidad = Number(item.cantidad) || 0;
      if (cantidad <= 0) return err(400, `Cantidad inválida para "${prod.nombre}".`);

      const key = `${prod.id}::${talleObj.talle.toUpperCase()}`;
      const acumulado = (pedidosPorVariante.get(key) || 0) + cantidad;
      pedidosPorVariante.set(key, acumulado);

      if (talleObj.stock < acumulado) {
        return err(409, `Sin stock suficiente: ${prod.nombre} — talle ${talleObj.talle} (quedan ${talleObj.stock})`);
      }
      const precioUnitario = item.precioUnitario != null && item.precioUnitario !== ""
        ? Number(item.precioUnitario)
        : Number(talleObj.precio) || 0;
      detalle.push({
        prod,
        talleObj,
        cantidad,
        precioUnitario,
        costoUnitario: Number(prod.costo) || 0
      });
    }

    // 2) Aplicar descuentos y movimientos
    const fecha = new Date().toISOString();
    const ventaId = uid("v");
    let total = 0, costoTotal = 0;

    const itemsVenta = detalle.map((d) => {
      d.talleObj.stock -= d.cantidad;
      d.prod.updatedAt = fecha;
      total += d.precioUnitario * d.cantidad;
      costoTotal += d.costoUnitario * d.cantidad;
      movimientos.push({
        id: uid("m"),
        fecha,
        tipo: "VENTA",
        productoId: d.prod.id,
        productoNombre: d.prod.nombre,
        color: d.prod.color || "",
        talle: d.talleObj.talle,
        cantidad: -d.cantidad,
        motivo: "Venta",
        ventaId
      });
      return {
        productoId: d.prod.id,
        productoNombre: d.prod.nombre,
        color: d.prod.color || "",
        talle: d.talleObj.talle,
        cantidad: d.cantidad,
        precioUnitario: d.precioUnitario,
        costoUnitario: d.costoUnitario
      };
    });

    const clienteNombre = (body.clienteNombre || "").trim();
    const esFiado = !!body.esFiado;
    let clienteVinculado = null;
    if (clienteNombre) {
      clienteVinculado = clientes.find(
        (c) => (c.nombre || "").trim().toLowerCase() === clienteNombre.toLowerCase()
      );
      if (!clienteVinculado && esFiado) {
        clienteVinculado = {
          id: uid("cli"),
          nombre: clienteNombre,
          telefono: "",
          direccion: "",
          notas: "",
          montoAdeudado: 0,
          creadoEn: fecha
        };
        clientes.push(clienteVinculado);
      }
    }
    if (esFiado) {
      if (!clienteVinculado) return err(400, "Para marcar una venta como fiado necesito el nombre del cliente.");
      clienteVinculado.montoAdeudado = (Number(clienteVinculado.montoAdeudado) || 0) + total;
    }

    const venta = {
      id: ventaId,
      fecha,
      items: itemsVenta,
      total,
      costoTotal,
      ganancia: total - costoTotal,
      formaPago: (body.formaPago || "").trim(),
      cliente: clienteNombre,
      clienteId: clienteVinculado ? clienteVinculado.id : null,
      esFiado,
      notas: (body.notas || "").trim(),
      anulada: false,
      cambios: []
    };
    ventas.push(venta);

    await guardarBase(store, { productos, movimientos, ventas, clientes });
    return json(200, { ok: true, venta, clientes });
  } catch (e) {
    return err(500, "No se pudo registrar la venta", e && e.message);
  }
};
