const { uniformarStore, guardarBase, checkPassword, normalizarProducto } = require("./_store.js");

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

  if (!body.config || !Array.isArray(body.products)) {
    return { statusCode: 400, body: JSON.stringify({ error: "Faltan datos (config/products)" }) };
  }

  try {
    const store = uniformarStore();
    const productos = body.products.map(normalizarProducto);
    await guardarBase(store, { config: body.config, productos });
    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ok: true, actualizado: new Date().toISOString() })
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        error: "No se pudieron guardar los cambios en el servidor",
        detail: String((err && err.message) || err)
      })
    };
  }
};
