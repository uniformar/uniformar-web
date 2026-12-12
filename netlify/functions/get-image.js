const { mediaStore } = require("./_store.js");
const { requireMethod } = require("./_http.js");

const VALID_ID = /^img_[a-zA-Z0-9_-]{8,64}$/;

// Sirve una imagen binaria desde el store "uniformar-media" con caché inmutable.
exports.handler = async function (event) {
  const badMethod = requireMethod(event, "GET");
  if (badMethod) return badMethod;

  const id = ((event.queryStringParameters && event.queryStringParameters.id) || "").trim();
  if (!VALID_ID.test(id)) {
    return { statusCode: 400, body: "ID de imagen inválido" };
  }

  try {
    const mStore = mediaStore();
    const entry = await mStore.getWithMetadata(id, { type: "arrayBuffer" });
    if (!entry || !entry.data) {
      return { statusCode: 404, body: "Imagen no encontrada" };
    }

    const contentType = (entry.metadata && entry.metadata.contentType) || "image/jpeg";
    const base64 = Buffer.from(entry.data).toString("base64");

    return {
      statusCode: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff"
      },
      body: base64,
      isBase64Encoded: true
    };
  } catch (e) {
    return { statusCode: 500, body: "No se pudo leer la imagen" };
  }
};
