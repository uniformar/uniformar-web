const { mediaStore, checkPassword, saveMediaFromDataUrl } = require("./_store.js");
const { json, err, parseBody, requireMethod } = require("./_http.js");

// Recibe una imagen (dataUrl) desde el panel de administración, la guarda
// en el store binario "uniformar-media" y devuelve una URL liviana (/api/img?id=...).
exports.handler = async function (event) {
  const badMethod = requireMethod(event, "POST");
  if (badMethod) return badMethod;

  const parsed = parseBody(event);
  if (!parsed.ok) return parsed.response;

  const auth = checkPassword(parsed.body);
  if (!auth.ok) return err(auth.status, auth.error);

  if (!parsed.body.dataUrl) {
    return err(400, "Falta la imagen (dataUrl)");
  }

  try {
    const mStore = mediaStore();
    const saved = await saveMediaFromDataUrl(mStore, parsed.body.dataUrl);
    return json(200, { ok: true, ...saved });
  } catch (e) {
    return err(400, (e && e.message) || "No se pudo subir la imagen");
  }
};
