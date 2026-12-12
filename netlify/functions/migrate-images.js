const {
  uniformarStore,
  mediaStore,
  cargarBase,
  guardarBase,
  checkPassword,
  isInlineImage,
  saveMediaFromDataUrl,
  getMediaStats
} = require("./_store.js");
const { json, err, parseBody, requireMethod } = require("./_http.js");

// Migra imágenes Base64 incrustadas en "config" y "productos" hacia el store
// "uniformar-media" por lotes seguros, creando un respaldo intacto previo
// en la clave "backup_pre_media_v1" la primera vez que se ejecuta.
exports.handler = async function (event) {
  const badMethod = requireMethod(event, "POST");
  if (badMethod) return badMethod;

  const parsed = parseBody(event);
  if (!parsed.ok) return parsed.response;

  const auth = checkPassword(parsed.body);
  if (!auth.ok) return err(auth.status, auth.error);

  const batchSize = Math.min(20, Math.max(1, Number(parsed.body.batchSize) || 10));

  try {
    const store = uniformarStore();
    const mStore = mediaStore();
    const { config, productos } = await cargarBase(store);

    const beforeStats = getMediaStats(config, productos);
    if (beforeStats.totalInline === 0) {
      return json(200, {
        ok: true,
        migratedNow: 0,
        remaining: 0,
        mediaStats: beforeStats,
        backupCreated: false
      });
    }

    // Respaldo automático no destructivo (solo se crea si no existe todavía)
    let backupCreated = false;
    const existingBackup = await store.get("backup_pre_media_v1");
    if (!existingBackup) {
      await store.setJSON("backup_pre_media_v1", {
        fecha: new Date().toISOString(),
        config,
        productos
      });
      backupCreated = true;
    }

    let migratedNow = 0;
    let configChanged = false;
    let productsChanged = false;

    for (const key of ["logoDataUrl", "bannerDataUrl", "faviconDataUrl"]) {
      if (migratedNow >= batchSize) break;
      if (isInlineImage(config[key])) {
        const saved = await saveMediaFromDataUrl(mStore, config[key]);
        config[key] = saved.url;
        configChanged = true;
        migratedNow++;
      }
    }

    for (let pi = 0; pi < productos.length && migratedNow < batchSize; pi++) {
      const p = productos[pi];
      if (!Array.isArray(p.imagenes)) continue;
      for (let ii = 0; ii < p.imagenes.length && migratedNow < batchSize; ii++) {
        if (isInlineImage(p.imagenes[ii])) {
          const saved = await saveMediaFromDataUrl(mStore, p.imagenes[ii]);
          p.imagenes[ii] = saved.url;
          productsChanged = true;
          migratedNow++;
        }
      }
    }

    if (configChanged || productsChanged) {
      await guardarBase(store, {
        config: configChanged ? config : undefined,
        productos: productsChanged ? productos : undefined
      });
    }

    const afterStats = getMediaStats(config, productos);
    return json(200, {
      ok: true,
      migratedNow,
      remaining: afterStats.totalInline,
      mediaStats: afterStats,
      backupCreated
    });
  } catch (e) {
    return err(500, "No se pudieron migrar las imágenes", e && e.message);
  }
};
