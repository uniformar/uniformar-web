const {
  uniformarStore,
  cargarBase,
  guardarBase,
  checkPassword,
  normalizarProductoV2,
  uid
} = require("./_store.js");
const { json, err, parseBody, requireMethod } = require("./_http.js");

// Guarda o elimina UN solo producto en el servidor sin pisar el resto del catálogo.
// Si el producto ya existe y se envía originalStocks (el stock que tenía el formulario
// al abrirse), los talles que el usuario NO modificó conservan el stock actual del servidor.
// Así una edición en la PC nunca pisa una venta recién hecha desde el celular.
exports.handler = async function (event) {
  const badMethod = requireMethod(event, "POST");
  if (badMethod) return badMethod;

  const parsed = parseBody(event);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;

  const auth = checkPassword(body);
  if (!auth.ok) return err(auth.status, auth.error);

  const action = body.action || "upsert";

  try {
    const store = uniformarStore();
    const { productos, movimientos } = await cargarBase(store);

    if (action === "delete") {
      const id = String(body.id || "").trim();
      if (!id) return err(400, "Falta el ID del producto a eliminar");
      const exists = productos.some((p) => p.id === id);
      if (!exists) return err(404, "Producto no encontrado");
      const next = productos.filter((p) => p.id !== id);
      await guardarBase(store, { productos: next });
      return json(200, { ok: true, deletedId: id });
    }

    if (action !== "upsert") {
      return err(400, "Acción inválida");
    }

    if (!body.product || typeof body.product !== "object") {
      return err(400, "Faltan datos del producto");
    }

    const incoming = normalizarProductoV2(body.product);
    if (!incoming.nombre) {
      return err(400, "El producto debe tener un nombre");
    }

    const now = new Date().toISOString();
    const idx = productos.findIndex((p) => p.id === incoming.id);
    const originalStocks = body.originalStocks && typeof body.originalStocks === "object" ? body.originalStocks : null;
    const newMovs = [];

    if (idx >= 0) {
      const serverProd = productos[idx];
      incoming.creadoEn = serverProd.creadoEn || incoming.creadoEn || now;
      incoming.updatedAt = now;
      incoming.legacyProductId = serverProd.legacyProductId || incoming.legacyProductId || null;
      incoming.legacyColor = serverProd.legacyColor || incoming.legacyColor || null;

      // Protección de concurrencia por talle
      const serverStockMap = new Map();
      (serverProd.talles || []).forEach((t) => {
        serverStockMap.set(String(t.talle || "").toUpperCase(), Number(t.stock) || 0);
      });

      incoming.talles = (incoming.talles || []).map((t) => {
        const key = String(t.talle || "").toUpperCase();
        const serverStock = serverStockMap.has(key) ? serverStockMap.get(key) : null;
        const formOriginal = originalStocks && Object.prototype.hasOwnProperty.call(originalStocks, key)
          ? Number(originalStocks[key])
          : null;

        // Si el usuario no tocó el stock en el formulario y el servidor tiene un valor actualizado,
        // respetamos el stock del servidor (p. ej. una venta hecha desde otro dispositivo).
        if (serverStock !== null && formOriginal !== null && t.stock === formOriginal && serverStock !== formOriginal) {
          return { ...t, stock: serverStock };
        }

        // Si el usuario efectivamente cambió el stock en el modal, dejamos movimiento auditable.
        const anterior = serverStock !== null ? serverStock : 0;
        const diff = t.stock - anterior;
        if (diff !== 0) {
          newMovs.push({
            id: uid("m"),
            fecha: now,
            tipo: diff > 0 ? "AJUSTE_POSITIVO" : "AJUSTE_NEGATIVO",
            productoId: incoming.id,
            productoNombre: incoming.nombre,
            color: incoming.color || "",
            talle: t.talle,
            cantidad: diff,
            motivo: "Edición de producto"
          });
        }
        return t;
      });

      productos[idx] = incoming;
    } else {
      incoming.creadoEn = now;
      incoming.updatedAt = now;
      (incoming.talles || []).forEach((t) => {
        if (t.stock > 0) {
          newMovs.push({
            id: uid("m"),
            fecha: now,
            tipo: "AJUSTE_POSITIVO",
            productoId: incoming.id,
            productoNombre: incoming.nombre,
            color: incoming.color || "",
            talle: t.talle,
            cantidad: t.stock,
            motivo: "Stock inicial"
          });
        }
      });
      productos.push(incoming);
    }

    if (newMovs.length) {
      movimientos.push(...newMovs);
    }

    await guardarBase(store, {
      productos,
      movimientos: newMovs.length ? movimientos : undefined
    });

    return json(200, { ok: true, product: incoming, nuevosMovimientos: newMovs });
  } catch (e) {
    return err(500, "No se pudo guardar el producto", e && e.message);
  }
};
