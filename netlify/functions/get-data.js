const { uniformarStore, cargarBase } = require("./_store.js");

exports.handler = async function (event) {
  if (event.httpMethod !== "GET") {
    return { statusCode: 405, body: "Method not allowed" };
  }
  try {
    const store = uniformarStore();
    const { config, productos, movimientos, ventas, compras, proveedores, clientes, categorias } = await cargarBase(store);
    const payload = {
      config,
      products: productos, // se mantiene el nombre "products" para no romper la tienda pública
      movimientos,
      ventas,
      compras,
      proveedores,
      clientes,
      categorias
    };
    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
        "Pragma": "no-cache",
        "Expires": "0"
      },
      body: JSON.stringify(payload)
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        error: "No se pudo leer el catálogo",
        detail: String((err && err.message) || err)
      })
    };
  }
};
