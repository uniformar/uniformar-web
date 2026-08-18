const { uniformarStore, guardarBase, checkPassword } = require("./_store.js");

// Guarda la lista completa de categorías. El orden del array define el
// orden en que se muestran en el filtro de la tienda pública, y "activo"
// controla si aparecen ahí (los productos que las usan no se tocan).
exports.handler = async function (event) {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method not allowed" };
  }
  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch (e) {
    return { statusCode: 400, body: JSON.stringify({ error: "JSON inválido" }) };
  }

  const auth = checkPassword(body);
  if (!auth.ok) return { statusCode: auth.status, body: JSON.stringify({ error: auth.error }) };

  if (!Array.isArray(body.categorias)) {
    return { statusCode: 400, body: JSON.stringify({ error: "Falta la lista de categorías" }) };
  }

  try {
    const store = uniformarStore();
    await guardarBase(store, { categorias: body.categorias });
    return { statusCode: 200, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ok: true }) };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: "No se pudieron guardar las categorías", detail: String((err && err.message) || err) })
    };
  }
};
