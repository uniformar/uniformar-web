import { $, toast } from "../shared/ui.js";
import { state, callAdminApi } from "./state.js";

export function compressImage(file, { maxDim = 1000, mime = "image/jpeg", quality = 0.82 } = {}) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        resolve(mime === "image/png" ? canvas.toDataURL("image/png") : canvas.toDataURL(mime, quality));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadImageFile(file, opts = {}) {
  const dataUrl = await compressImage(file, opts);
  const res = await callAdminApi("/api/upload-image", { dataUrl });
  return res.url;
}

export function renderMigrationBanner(onComplete) {
  const box = $("#media-migration-banner");
  if (!box) return;
  const stats = state.mediaStats || { totalInline: 0, totalUrl: 0 };
  if (!stats.totalInline) {
    box.classList.add("hidden");
    box.innerHTML = "";
    return;
  }

  box.classList.remove("hidden");
  box.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">
      <div style="flex:1;min-width:240px;">
        <strong style="color:var(--navy);font-size:.95rem;">⚡ Optimización de imágenes pendiente (${stats.totalInline} foto${stats.totalInline === 1 ? "" : "s"})</strong>
        <p style="margin:4px 0 0;font-size:.83rem;color:var(--muted);">
          Detectamos imágenes guardadas dentro del JSON del catálogo. Migralas al almacenamiento dedicado para acelerar la web y evitar el límite de 6 MB. Se crea un respaldo automático intacto antes de tocar nada.
        </p>
        <div id="mig-progress" style="font-size:.82rem;color:var(--navy);font-weight:600;margin-top:6px;"></div>
      </div>
      <button class="btn btn-navy btn-sm" id="mig-start-btn" type="button">Migrar fotos ahora</button>
    </div>`;

  const btn = $("#mig-start-btn", box);
  const progress = $("#mig-progress", box);
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    btn.textContent = "Migrando…";
    let totalMigrated = 0;
    let remaining = stats.totalInline;
    try {
      while (remaining > 0) {
        progress.textContent = `Procesando lote… (${totalMigrated} migradas, faltan ${remaining})`;
        const res = await callAdminApi("/api/migrate-images", { batchSize: 10 });
        totalMigrated += res.migratedNow || 0;
        remaining = res.remaining || 0;
        state.mediaStats = res.mediaStats || state.mediaStats;
        if (res.backupCreated) {
          toast("Respaldo de seguridad creado (backup_pre_media_v1) ✓");
        }
        if ((res.migratedNow || 0) === 0) break;
      }
      progress.textContent = `Listo: ${totalMigrated} imagen(es) migradas sin pérdidas ✓`;
      toast(`Migración completada: ${totalMigrated} imagen(es) optimizadas ✓`, false, true);
      if (typeof onComplete === "function") await onComplete();
    } catch (err) {
      btn.disabled = false;
      btn.textContent = "Reintentar migración";
      progress.textContent = "Ocurrió un error. Las fotos ya migradas quedaron a salvo y podés reintentar.";
      toast(err.message || "Error durante la migración", true, true);
    }
  });
}
