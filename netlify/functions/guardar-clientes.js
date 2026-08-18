const { uniformarStore, guardarBase, checkPassword } = require("./_store.js");

// Guarda la lista completa de clientes (alta manual, edición de datos de
// contacto, o ajuste manual del saldo). Los pagos puntuales usan
// registrar-pago-cliente.js en cambio, para que quede el registro del pago.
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

  if (!Array.isArray(body.clientes)) {
    return { statusCode: 400, body: JSON.stringify({ error: "Falta la lista de clientes" }) };
  }

  try {
    const store = uniformarStore();
    await guardarBase(store, { clientes: body.clientes });
    return { statusCode: 200, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ok: true }) };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: "No se pudieron guardar los clientes", detail: String((err && err.message) || err) })
    };
  }
};
