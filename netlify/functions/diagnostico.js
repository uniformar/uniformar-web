const { uniformarStore, mediaStore, cargarCatalogoPublico, getMediaStats } = require("./_store.js");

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

    const [rawProds, ventas, compras, movimientos, backupMedia, backupV2, backupSizes] = await Promise.all([
      store.get("productos", { type: "json" }),
      store.get("ventas", { type: "json" }),
      store.get("compras", { type: "json" }),
      store.get("movimientos", { type: "json" }),
      store.get("backup_pre_media_v1"),
      store.get("backup_pre_schema_v2"),
      store.get("backup_pre_size_norm_v1")
    ]);
    const { config, productos, categorias } = await cargarCatalogoPublico(store);
    const mediaStats = getMediaStats(config, productos);
    const todosV2 = Array.isArray(rawProds) && rawProds.every((p) => p && p.schemaVersion === 2);

    resultado.datosGuardadosAhora = {
      nombreTienda: config.nombreTienda,
      schemaPersistidoV2: todosV2,
      backupMediaExiste: !!backupMedia,
      backupSchemaV2Existe: !!backupV2,
      backupSizesNormExiste: !!backupSizes,
      cantidadProductos: productos.length,
      cantidadVentasActivas: (ventas || []).filter((v) => !v.anulada).length,
      cantidadVentasAnuladas: (ventas || []).filter((v) => v.anulada).length,
      cantidadCompras: (compras || []).length,
      cantidadMovimientos: (movimientos || []).length,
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
