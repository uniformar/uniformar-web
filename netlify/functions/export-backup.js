const { uniformarStore, cargarBase, checkPassword } = require("./_store.js");
const { json, err, parseBody, requireMethod } = require("./_http.js");

// Devuelve una copia de seguridad completa de toda la base operativa en JSON.
exports.handler = async function (event) {
  const badMethod = requireMethod(event, "POST");
  if (badMethod) return badMethod;

  const parsed = parseBody(event);
  if (!parsed.ok) return parsed.response;

  const auth = checkPassword(parsed.body);
  if (!auth.ok) return err(auth.status, auth.error);

  try {
    const store = uniformarStore();
    const base = await cargarBase(store);
    return json(200, {
      exportedAt: new Date().toISOString(),
      schemaVersion: 2,
      config: base.config,
      productos: base.productos,
      ventas: base.ventas,
      compras: base.compras,
      proveedores: base.proveedores,
      clientes: base.clientes,
      categorias: base.categorias,
      movimientos: base.movimientos
    });
  } catch (e) {
    return err(500, "No se pudo generar la copia de seguridad", e && e.message);
  }
};
