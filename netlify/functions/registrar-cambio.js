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

// Registra un cambio de prenda en un solo paso atómico:
// 1) Reingresa stock del ambo/talle devuelto (+cantidad, movimiento CAMBIO_ENTRADA)
// 2) Descuenta stock del ambo/talle entregado (-cantidad, movimiento CAMBIO_SALIDA)
// 3) Si está vinculado a una venta reciente, actualiza su ítem, total, ganancia y deuda si era fiada.
exports.handler = async function (event) {
  const badMethod = requireMethod(event, "POST");
  if (badMethod) return badMethod;

  const parsed = parseBody(event);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;

  const auth = checkPassword(body);
  if (!auth.ok) return err(auth.status, auth.error);

  const ventaId = body.ventaId ? String(body.ventaId).trim() : null;
  const devuelto = body.devuelto || {};
  const entregado = body.entregado || {};
  const cantidad = Math.max(1, Number(body.cantidad || devuelto.cantidad || entregado.cantidad) || 1);
  const motivo = String(body.motivo || "").trim() || "Cambio de prenda";
  const formaPagoDiferencia = String(body.formaPagoDiferencia || "").trim();

  if (!devuelto.productoId || !devuelto.talle) {
    return err(400, "Faltan los datos del producto/talle devuelto");
  }
  if (!entregado.productoId || !entregado.talle) {
    return err(400, "Faltan los datos del producto/talle nuevo a entregar");
  }

  try {
    const store = uniformarStore();
    const { productos, movimientos, ventas, clientes } = await cargarBase(store);

    let venta = null;
    if (ventaId) {
      venta = ventas.find((v) => v.id === ventaId);
      if (!venta) return err(404, "No encontré la venta asociada.");
      if (venta.anulada) return err(409, "No se puede registrar un cambio sobre una venta anulada.");
    }

    const prodDev = buscarProductoParaItem(productos, {
      productoId: devuelto.productoId,
      color: devuelto.color
    });
    if (!prodDev) return err(404, "No encontré el producto devuelto en el catálogo.");

    const prodEnt = buscarProductoParaItem(productos, {
      productoId: entregado.productoId,
      color: entregado.color
    });
    if (!prodEnt) return err(404, "No encontré el producto nuevo a entregar.");

    const talleEnt = (prodEnt.talles || []).find(
      (t) => String(t.talle).toUpperCase() === String(entregado.talle).toUpperCase()
    );
    if (!talleEnt) return err(400, `"${prodEnt.nombre}": no encontré el talle "${entregado.talle}".`);

    // Evitar cambio idéntico sin efecto
    if (prodDev.id === prodEnt.id && String(devuelto.talle).toUpperCase() === String(talleEnt.talle).toUpperCase()) {
      return err(400, "El producto y talle nuevo son iguales al devuelto.");
    }

    // Validar stock disponible del nuevo ambo antes de tocar nada
    if (talleEnt.stock < cantidad) {
      return err(409, `Sin stock suficiente de ${prodEnt.nombre} talle ${talleEnt.talle} (quedan ${talleEnt.stock}).`);
    }

    // Buscar o recrear talle devuelto
    let talleDev = (prodDev.talles || []).find(
      (t) => String(t.talle).toUpperCase() === String(devuelto.talle).toUpperCase()
    );
    if (!talleDev) {
      talleDev = {
        talle: String(devuelto.talle).trim(),
        stock: 0,
        precio: Number(devuelto.precioUnitario) || 0,
        precioAnterior: 0
      };
      prodDev.talles.push(talleDev);
      prodDev.talles = ordenarTallesObjs(prodDev.talles);
    }

    const now = new Date().toISOString();
    const cambioId = uid("chg");

    const precioDevUnit = devuelto.precioUnitario != null && devuelto.precioUnitario !== ""
      ? Number(devuelto.precioUnitario)
      : Number(talleDev.precio) || 0;
    const precioEntUnit = entregado.precioUnitario != null && entregado.precioUnitario !== ""
      ? Number(entregado.precioUnitario)
      : Number(talleEnt.precio) || 0;
    const costoDevUnit = Number(devuelto.costoUnitario != null ? devuelto.costoUnitario : prodDev.costo) || 0;
    const costoEntUnit = Number(prodEnt.costo) || 0;

    const diferencia = (precioEntUnit - precioDevUnit) * cantidad;
    const diffCosto = (costoEntUnit - costoDevUnit) * cantidad;

    // 1) Aplicar movimiento de stock
    talleDev.stock += cantidad;
    talleEnt.stock -= cantidad;
    prodDev.updatedAt = now;
    prodEnt.updatedAt = now;

    const movEntrada = {
      id: uid("m"),
      fecha: now,
      tipo: "CAMBIO_ENTRADA",
      productoId: prodDev.id,
      productoNombre: prodDev.nombre,
      color: prodDev.color || "",
      talle: talleDev.talle,
      cantidad: cantidad,
      motivo: `${motivo} (devuelve)`,
      ventaId: venta ? venta.id : undefined,
      cambioId
    };
    const movSalida = {
      id: uid("m"),
      fecha: now,
      tipo: "CAMBIO_SALIDA",
      productoId: prodEnt.id,
      productoNombre: prodEnt.nombre,
      color: prodEnt.color || "",
      talle: talleEnt.talle,
      cantidad: -cantidad,
      motivo: `${motivo} (lleva)`,
      ventaId: venta ? venta.id : undefined,
      cambioId
    };
    movimientos.push(movEntrada, movSalida);

    // 2) Si está vinculado a una venta, actualizar el registro de venta para mantener caja y reportes exactos
    const cambioReg = {
      id: cambioId,
      fecha: now,
      cantidad,
      devuelto: {
        productoId: prodDev.id,
        productoNombre: prodDev.nombre,
        color: prodDev.color || "",
        talle: talleDev.talle,
        precioUnitario: precioDevUnit
      },
      entregado: {
        productoId: prodEnt.id,
        productoNombre: prodEnt.nombre,
        color: prodEnt.color || "",
        talle: talleEnt.talle,
        precioUnitario: precioEntUnit
      },
      diferencia,
      formaPagoDiferencia,
      motivo
    };

    if (venta) {
      // Actualizar ítems vigentes de la venta para que una eventual anulación posterior devuelva el producto correcto
      const itemIndex = typeof body.itemIndex === "number" ? body.itemIndex : (venta.items || []).findIndex(
        (it) =>
          (it.productoId === prodDev.id || it.productoId === prodDev.legacyProductId) &&
          String(it.talle).toUpperCase() === String(talleDev.talle).toUpperCase() &&
          (Number(it.cantidad) || 0) >= cantidad
      );

      if (itemIndex >= 0 && venta.items[itemIndex]) {
        const orig = venta.items[itemIndex];
        if (orig.cantidad === cantidad) {
          venta.items[itemIndex] = {
            productoId: prodEnt.id,
            productoNombre: prodEnt.nombre,
            color: prodEnt.color || "",
            talle: talleEnt.talle,
            cantidad,
            precioUnitario: precioEntUnit,
            costoUnitario: costoEntUnit
          };
        } else if (orig.cantidad > cantidad) {
          orig.cantidad -= cantidad;
          venta.items.push({
            productoId: prodEnt.id,
            productoNombre: prodEnt.nombre,
            color: prodEnt.color || "",
            talle: talleEnt.talle,
            cantidad,
            precioUnitario: precioEntUnit,
            costoUnitario: costoEntUnit
          });
        }
      }

      venta.total = Math.max(0, (Number(venta.total) || 0) + diferencia);
      venta.costoTotal = Math.max(0, (Number(venta.costoTotal) || 0) + diffCosto);
      venta.ganancia = venta.total - venta.costoTotal;
      venta.cambios = venta.cambios || [];
      venta.cambios.push(cambioReg);

      if (venta.esFiado && venta.clienteId && diferencia !== 0) {
        const cli = clientes.find((c) => c.id === venta.clienteId);
        if (cli) {
          cli.montoAdeudado = Math.max(0, (Number(cli.montoAdeudado) || 0) + diferencia);
        }
      }
    }

    await guardarBase(store, {
      productos,
      movimientos,
      ventas: venta ? ventas : undefined,
      clientes: venta ? clientes : undefined
    });

    return json(200, {
      ok: true,
      cambio: cambioReg,
      venta,
      products: productos,
      clientes,
      nuevosMovimientos: [movEntrada, movSalida]
    });
  } catch (e) {
    return err(500, "No se pudo registrar el cambio", e && e.message);
  }
};
