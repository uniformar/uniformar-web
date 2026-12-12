const { uniformarStore, mediaStore, cargarBase, getMediaStats } = require("./_store.js");

// Visitá /api/diagnostico en el navegador para chequear si Netlify Blobs
// (datos y medios) está andando bien. No expone información sensible.
exports.handler = async function () {
  const resultado = {
    fecha: new Date().toISOString(),
    variableAdminPassword: !!process.env.ADMIN_PASSWORD,
    variablesBlobsManuales: !!(process.env.BLOBS_SITE_ID && process.env.BLOBS_TOKEN),
    escrituraLectura: null,
    mediaStoreOk: null,
    error: null,
    datosGuardadosAhora: null
  };
  try {
    const store = uniformarStore();
    const marca = "ok-" + Date.now();
    await store.set("diagnostico", marca);
    const leido = await store.get("diagnostico");
    resultado.escrituraLectura = leido === marca ? "FUNCIONA CORRECTAMENTE ✓" : "Escribió pero leyó distinto: " + leido;

    const mStore = mediaStore();
    await mStore.set("diagnostico", marca);
    const leidoMedia = await mStore.get("diagnostico");
    resultado.mediaStoreOk = leidoMedia === marca ? "FUNCIONA CORRECTAMENTE ✓" : "Falló lectura en media store";

    const { config, productos, movimientos, ventas, compras, proveedores, clientes, categorias } = await cargarBase(store);
    const mediaStats = getMediaStats(config, productos);

    resultado.datosGuardadosAhora = {
      nombreTienda: config.nombreTienda,
      cantidadProductos: productos.length,
      cantidadMovimientos: movimientos.length,
      cantidadVentas: ventas.length,
      cantidadCompras: compras.length,
      cantidadProveedores: proveedores.length,
      cantidadClientes: clientes.length,
      cantidadCategorias: categorias.length,
      mediaStats
    };
  } catch (err) {
    resultado.escrituraLectura = "FALLÓ ✗";
    resultado.error = String((err && err.stack) || err);
  }
  return {
    statusCode: 200,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    body: JSON.stringify(resultado, null, 2)
  };
};
