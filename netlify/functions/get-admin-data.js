const { uniformarStore, cargarBase, checkPassword, getMediaStats } = require("./_store.js");
const { json, err, parseBody, requireMethod } = require("./_http.js");

exports.handler = async function (event) {
  const badMethod = requireMethod(event, "POST");
  if (badMethod) return badMethod;

  const parsed = parseBody(event);
  if (!parsed.ok) return parsed.response;

  const auth = checkPassword(parsed.body);
  if (!auth.ok) return err(auth.status, auth.error);

  try {
    const store = uniformarStore();
    const {
      config,
      productos,
      movimientos,
      ventas,
      compras,
      proveedores,
      clientes,
      categorias,
      schemaMigratedNow,
      sizesNormalizedNow
    } = await cargarBase(store);
    const mediaStats = getMediaStats(config, productos);

    return json(200, {
      config,
      products: productos,
      movimientos,
      ventas,
      compras,
      proveedores,
      clientes,
      categorias,
      mediaStats,
      schemaVersion: 2,
      schemaMigratedNow: !!schemaMigratedNow,
      sizesNormalizedNow: !!sizesNormalizedNow
    });
  } catch (e) {
    return err(500, "No se pudo leer la información del panel", e && e.message);
  }
};
