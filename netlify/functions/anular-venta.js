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

// Anula una venta existente de forma atómica:
// - Devuelve el stock de cada prenda (incluso si el talle se había borrado)
// - Descuenta la deuda del cliente si la venta había sido fiada
// - Marca la venta como anulada (conserva trazabilidad, pero sale de totales/reportes)
// - Deja un movimiento ANULACION_VENTA por cada ítem
exports.handler = async function (event) {
  const badMethod = requireMethod(event, "POST");
  if (badMethod) return badMethod;

  const parsed = parseBody(event);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;

  const auth = checkPassword(body);
  if (!auth.ok) return err(auth.status, auth.error);

  const ventaId = String(body.ventaId || "").trim();
  if (!ventaId) return err(400, "Falta ventaId");
  const motivo = String(body.motivo || "").trim() || "Anulación de venta";

  try {
    const store = uniformarStore();
    const { productos, movimientos, ventas, clientes } = await cargarBase(store);

    const venta = ventas.find((v) => v.id === ventaId);
    if (!venta) return err(404, "No encontré esa venta.");
    if (venta.anulada) return err(409, "Esta venta ya fue anulada.");

    const now = new Date().toISOString();
    const nuevosMovimientos = [];
    const productosNoEncontrados = [];

    // Reponer cada ítem vigente de la venta
    for (const item of venta.items || []) {
      const cant = Number(item.cantidad) || 0;
      if (cant <= 0) continue;

      const prod = buscarProductoParaItem(productos, item);
      if (prod) {
        let talleObj = (prod.talles || []).find(
          (t) => String(t.talle).toUpperCase() === String(item.talle || "").toUpperCase()
        );
        if (!talleObj) {
          talleObj = {
            talle: String(item.talle || "").trim(),
            stock: 0,
            precio: Number(item.precioUnitario) || 0,
            precioAnterior: 0
          };
          prod.talles.push(talleObj);
          prod.talles = ordenarTallesObjs(prod.talles);
        }
        talleObj.stock += cant;
        prod.updatedAt = now;
      } else {
        productosNoEncontrados.push(`${item.productoNombre} (${item.talle})`);
      }

      const mov = {
        id: uid("m"),
        fecha: now,
        tipo: "ANULACION_VENTA",
        productoId: prod ? prod.id : item.productoId,
        productoNombre: item.productoNombre,
        color: (prod && prod.color) || item.color || "",
        talle: item.talle,
        cantidad: cant,
        motivo,
        ventaId: venta.id
      };
      movimientos.push(mov);
      nuevosMovimientos.push(mov);
    }

    // Si fue fiado, descontar el total vigente de la deuda del cliente
    if (venta.esFiado && venta.clienteId) {
      const cli = clientes.find((c) => c.id === venta.clienteId);
      if (cli) {
        cli.montoAdeudado = Math.max(0, (Number(cli.montoAdeudado) || 0) - (Number(venta.total) || 0));
      }
    }

    venta.anulada = true;
    venta.anuladaEn = now;
    venta.motivoAnulacion = motivo;

    await guardarBase(store, { productos, movimientos, ventas, clientes });
    return json(200, {
      ok: true,
      venta,
      products: productos,
      clientes,
      nuevosMovimientos,
      advertencia: productosNoEncontrados.length
        ? `Venta anulada, pero estos productos ya no existían en catálogo: ${productosNoEncontrados.join(", ")}`
        : ""
    });
  } catch (e) {
    return err(500, "No se pudo anular la venta", e && e.message);
  }
};
