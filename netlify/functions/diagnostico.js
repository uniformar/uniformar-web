const { uniformarStore, cargarBase } = require("./_store.js");

// Visitá /api/diagnostico en el navegador para chequear si el guardado de
// datos (Netlify Blobs) está andando bien, y qué hay guardado realmente en
// el servidor ahora mismo. No expone información sensible.
exports.handler = async function () {
  const resultado = {
    fecha: new Date().toISOString(),
    variableAdminPassword: !!process.env.ADMIN_PASSWORD,
    variablesBlobsManuales: !!(process.env.BLOBS_SITE_ID && process.env.BLOBS_TOKEN),
    escrituraLectura: null,
    error: null,
    datosGuardadosAhora: null
  };
  try {
    const store = uniformarStore();
    const marca = "ok-" + Date.now();
    await store.set("diagnostico", marca);
    const leido = await store.get("diagnostico");
    resultado.escrituraLectura = leido === marca ? "FUNCIONA CORRECTAMENTE ✓" : "Escribió pero leyó distinto: " + leido;

    const { config, productos, movimientos, ventas, compras, proveedores, clientes, categorias } = await cargarBase(store);
    resultado.datosGuardadosAhora = {
      nombreTienda: config.nombreTienda,
      heroTitulo: config.heroTitulo,
      cantidadProductos: productos.length,
      nombresProductos: productos.map((p) => p.nombre),
      cantidadMovimientos: movimientos.length,
      cantidadVentas: ventas.length,
      cantidadCompras: compras.length,
      cantidadProveedores: proveedores.length,
      cantidadClientes: clientes.length,
      cantidadCategorias: categorias.length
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
