const { uniformarStore, guardarBase, checkPassword } = require("./_store.js");

// Guarda la lista completa de proveedores. Se usa para editar teléfono/notas
// o borrar un proveedor desde el panel (no para registrar compras: eso lo
// hace registrar-compra.js, que crea el proveedor solo si hace falta).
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

  if (!Array.isArray(body.proveedores)) {
    return { statusCode: 400, body: JSON.stringify({ error: "Falta la lista de proveedores" }) };
  }

  try {
    const store = uniformarStore();
    await guardarBase(store, { proveedores: body.proveedores });
    return { statusCode: 200, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ok: true }) };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: "No se pudieron guardar los proveedores", detail: String((err && err.message) || err) })
    };
  }
};
