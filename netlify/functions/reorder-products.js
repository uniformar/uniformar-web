const { uniformarStore, cargarBase, guardarBase, checkPassword } = require("./_store.js");
const { json, err, parseBody, requireMethod } = require("./_http.js");

// Reordena los productos únicamente por su lista de IDs, sin arriesgar sobrescribir stock ni precios.
exports.handler = async function (event) {
  const badMethod = requireMethod(event, "POST");
  if (badMethod) return badMethod;

  const parsed = parseBody(event);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;

  const auth = checkPassword(body);
  if (!auth.ok) return err(auth.status, auth.error);

  if (!Array.isArray(body.orderedIds) || !body.orderedIds.length) {
    return err(400, "Falta la lista orderedIds");
  }

  try {
    const store = uniformarStore();
    const { productos } = await cargarBase(store);
    const byId = new Map(productos.map((p) => [p.id, p]));
    const seen = new Set();
    const reordered = [];

    for (const id of body.orderedIds) {
      if (byId.has(id) && !seen.has(id)) {
        reordered.push(byId.get(id));
        seen.add(id);
      }
    }
    // Conservar al final cualquier producto que se haya creado en otro dispositivo
    for (const p of productos) {
      if (!seen.has(p.id)) reordered.push(p);
    }

    await guardarBase(store, { productos: reordered });
    return json(200, { ok: true, orderedIds: reordered.map((p) => p.id) });
  } catch (e) {
    return err(500, "No se pudo actualizar el orden", e && e.message);
  }
};
