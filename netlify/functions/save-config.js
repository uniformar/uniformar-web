const { uniformarStore, cargarBase, guardarBase, checkPassword, DEFAULT_CONFIG } = require("./_store.js");
const { json, err, parseBody, requireMethod } = require("./_http.js");

// Guarda únicamente la configuración de tienda/contacto sin tocar los productos ni el stock.
exports.handler = async function (event) {
  const badMethod = requireMethod(event, "POST");
  if (badMethod) return badMethod;

  const parsed = parseBody(event);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;

  const auth = checkPassword(body);
  if (!auth.ok) return err(auth.status, auth.error);

  if (!body.config || typeof body.config !== "object") {
    return err(400, "Falta el objeto config");
  }

  try {
    const store = uniformarStore();
    const { config: current } = await cargarBase(store);
    const merged = { ...DEFAULT_CONFIG, ...current, ...body.config };
    await guardarBase(store, { config: merged });
    return json(200, { ok: true, config: merged });
  } catch (e) {
    return err(500, "No se pudo guardar la configuración", e && e.message);
  }
};
