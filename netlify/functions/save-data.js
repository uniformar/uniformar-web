const { uniformarStore, guardarBase, checkPassword, normalizarProductoV2 } = require("./_store.js");
const { json, err, parseBody, requireMethod } = require("./_http.js");

exports.handler = async function (event) {
  const badMethod = requireMethod(event, "POST");
  if (badMethod) return badMethod;

  const parsed = parseBody(event);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;

  const auth = checkPassword(body);
  if (!auth.ok) return err(auth.status, auth.error);

  if (!body.config || !Array.isArray(body.products)) {
    return err(400, "Faltan datos (config/products)");
  }

  try {
    const store = uniformarStore();
    const productos = body.products.map(normalizarProductoV2);
    await guardarBase(store, { config: body.config, productos });
    return json(200, { ok: true, actualizado: new Date().toISOString() });
  } catch (e) {
    return err(500, "No se pudieron guardar los cambios en el servidor", e && e.message);
  }
};
