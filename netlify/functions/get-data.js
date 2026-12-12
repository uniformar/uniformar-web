const {
  uniformarStore,
  cargarCatalogoPublico,
  sanitizePublicConfig,
  sanitizePublicProduct
} = require("./_store.js");
const { json, err, requireMethod } = require("./_http.js");

// Endpoint PÚBLICO para la tienda.
// Devuelve únicamente configuración pública, categorías activas y productos
// activos SIN costos ni datos privados del negocio (ventas, clientes, etc.).
exports.handler = async function (event) {
  const badMethod = requireMethod(event, "GET");
  if (badMethod) return badMethod;

  try {
    const store = uniformarStore();
    const { config, productos, categorias } = await cargarCatalogoPublico(store);
    const publicProducts = productos
      .filter((p) => p.activo !== false)
      .map(sanitizePublicProduct);
    const publicCategorias = (categorias || []).filter((c) => c && c.activo !== false);

    return json(200, {
      config: sanitizePublicConfig(config),
      products: publicProducts,
      categorias: publicCategorias
    });
  } catch (e) {
    return err(500, "No se pudo leer el catálogo", e && e.message);
  }
};
