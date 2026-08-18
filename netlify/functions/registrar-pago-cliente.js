const { uniformarStore, cargarBase, guardarBase, checkPassword, uid } = require("./_store.js");

// Descuenta un pago de la cuenta corriente de un cliente y deja registro
// (fecha, monto, motivo) dentro del propio cliente.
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

  const { clienteId, monto, motivo } = body;
  const montoNum = Number(monto);
  if (!clienteId || !Number.isFinite(montoNum) || montoNum <= 0) {
    return { statusCode: 400, body: JSON.stringify({ error: "Faltan datos válidos para registrar el pago" }) };
  }

  try {
    const store = uniformarStore();
    const { clientes } = await cargarBase(store);
    const cliente = clientes.find((c) => c.id === clienteId);
    if (!cliente) return { statusCode: 404, body: JSON.stringify({ error: "Cliente no encontrado" }) };

    cliente.montoAdeudado = Math.max(0, (Number(cliente.montoAdeudado) || 0) - montoNum);
    cliente.pagos = cliente.pagos || [];
    cliente.pagos.push({ id: uid("pg"), fecha: new Date().toISOString(), monto: montoNum, motivo: (motivo || "").trim() });

    await guardarBase(store, { clientes });
    return { statusCode: 200, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ok: true, cliente }) };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: "No se pudo registrar el pago", detail: String((err && err.message) || err) })
    };
  }
};
