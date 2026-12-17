import { $, toast } from "../shared/ui.js";
import { state, saveConfigApi, callAdminApi } from "./state.js";
import { uploadImageFile } from "./media.js";

export function renderConfig() {
  const c = state.config || {};
  $("#cfg-nombre").value = c.nombreTienda || "";
  $("#cfg-whatsapp").value = c.whatsapp || "";
  $("#cfg-desc").value = c.descripcion || "";
  $("#cfg-instagram").value = c.instagram || "";
  $("#cfg-ubicacion").value = c.ubicacion || "";
  $("#cfg-envios").value = c.mensajeEnvios || "";
  $("#cfg-horarios").value = c.horarios || "";
  $("#cfg-metodospago").value = c.metodosPago || "";

  $("#cfg-herotitulo").value = c.heroTitulo || "";
  $("#cfg-herotag").value = c.heroTagline || "";
  $("#cfg-colorprimario").value = c.colorPrimario || "#05396C";
  $("#cfg-colorprimario-hex").value = c.colorPrimario || "#05396C";
  $("#cfg-coloracento").value = c.colorAcento || "#00AEEF";
  $("#cfg-coloracento-hex").value = c.colorAcento || "#00AEEF";
  $("#cfg-mostrarprecios").checked = c.mostrarPrecios !== false;
  $("#logo-preview-img").src = c.logoDataUrl || "images/logo.png";
  $("#favicon-preview-img").src = c.faviconDataUrl || "images/logo-stacked.png";

  if (c.bannerDataUrl) {
    $("#banner-preview-img").src = c.bannerDataUrl;
    $("#banner-preview-img").style.display = "";
    $("#banner-preview-empty").style.display = "none";
  } else {
    $("#banner-preview-img").style.display = "none";
    $("#banner-preview-empty").style.display = "";
  }

  const guiaImg = $("#guia-preview-img");
  const guiaEmpty = $("#guia-preview-empty");
  if (guiaImg && guiaEmpty) {
    if (c.guiaTallesImg) {
      guiaImg.src = c.guiaTallesImg;
      guiaImg.style.display = "";
      guiaEmpty.style.display = "none";
    } else {
      guiaImg.style.display = "none";
      guiaEmpty.style.display = "";
    }
  }
  const guiaNota = $("#cfg-guia-nota");
  if (guiaNota) guiaNota.value = c.guiaTallesNota || "";
}

function linkColorPair(colorId, hexId) {
  $(colorId).addEventListener("input", () => { $(hexId).value = $(colorId).value; });
  $(hexId).addEventListener("input", () => {
    const v = $(hexId).value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(v)) $(colorId).value = v;
  });
}

export function initSettingsEvents() {
  linkColorPair("#cfg-colorprimario", "#cfg-colorprimario-hex");
  linkColorPair("#cfg-coloracento", "#cfg-coloracento-hex");

  $("#save-config-btn").addEventListener("click", async () => {
    const nextConfig = {
      ...state.config,
      nombreTienda: $("#cfg-nombre").value.trim() || "UniformAR",
      whatsapp: $("#cfg-whatsapp").value.replace(/\D/g, ""),
      descripcion: $("#cfg-desc").value.trim(),
      instagram: $("#cfg-instagram").value.trim().replace("@", ""),
      ubicacion: $("#cfg-ubicacion").value.trim(),
      mensajeEnvios: $("#cfg-envios").value.trim(),
      horarios: $("#cfg-horarios").value.trim(),
      metodosPago: $("#cfg-metodospago").value.trim()
    };
    await saveConfigApi(nextConfig, "Datos de contacto guardados ✓");
    renderConfig();
  });

  $("#cfg-logo-input").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const url = await uploadImageFile(file, { maxDim: 500, mime: "image/png" });
      state.config.logoDataUrl = url;
      $("#logo-preview-img").src = url;
      toast('Logo subido. Tocá "Guardar apariencia" para publicarlo.');
    } catch (err) {
      toast("No se pudo subir el logo: " + (err.message || ""), true);
    }
  });

  $("#cfg-logo-reset").addEventListener("click", () => {
    state.config.logoDataUrl = "";
    $("#logo-preview-img").src = "images/logo.png";
    toast('Logo restaurado al original. Tocá "Guardar apariencia" para publicarlo.');
  });

  $("#cfg-favicon-input").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const url = await uploadImageFile(file, { maxDim: 180, mime: "image/png" });
      state.config.faviconDataUrl = url;
      $("#favicon-preview-img").src = url;
      toast('Favicon subido. Tocá "Guardar apariencia" para publicarlo.');
    } catch (err) {
      toast("No se pudo subir el favicon: " + (err.message || ""), true);
    }
  });

  $("#cfg-banner-input").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const url = await uploadImageFile(file, { maxDim: 1400, mime: "image/jpeg", quality: 0.85 });
      state.config.bannerDataUrl = url;
      renderConfig();
      toast('Banner subido. Tocá "Guardar apariencia" para publicarlo.');
    } catch (err) {
      toast("No se pudo subir el banner: " + (err.message || ""), true);
    }
  });

  $("#cfg-banner-reset").addEventListener("click", () => {
    state.config.bannerDataUrl = "";
    renderConfig();
    toast('Banner quitado. Tocá "Guardar apariencia" para publicarlo.');
  });

  const guiaInput = $("#cfg-guia-input");
  if (guiaInput) {
    guiaInput.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const url = await uploadImageFile(file, { maxDim: 1400, mime: "image/jpeg", quality: 0.88 });
        state.config.guiaTallesImg = url;
        renderConfig();
        toast('Imagen de guía de talles subida. Tocá "Guardar guía de talles" para publicarla.');
      } catch (err) {
        toast("No se pudo subir la imagen de guía de talles: " + (err.message || ""), true);
      }
    });
  }

  const guiaReset = $("#cfg-guia-reset");
  if (guiaReset) {
    guiaReset.addEventListener("click", () => {
      state.config.guiaTallesImg = "";
      renderConfig();
      toast('Imagen quitada (se usará la tabla orientativa). Tocá "Guardar guía de talles".');
    });
  }

  const saveGuiaBtn = $("#save-guia-btn");
  if (saveGuiaBtn) {
    saveGuiaBtn.addEventListener("click", async () => {
      const nextConfig = {
        ...state.config,
        guiaTallesImg: state.config.guiaTallesImg || "",
        guiaTallesNota: ($("#cfg-guia-nota") ? $("#cfg-guia-nota").value.trim() : "")
      };
      await saveConfigApi(nextConfig, "Guía de talles guardada ✓");
      renderConfig();
    });
  }

  $("#save-apariencia-btn").addEventListener("click", async () => {
    const nextConfig = {
      ...state.config,
      heroTitulo: $("#cfg-herotitulo").value.trim() || "UNIFORMAR",
      heroTagline: $("#cfg-herotag").value.trim(),
      colorPrimario: $("#cfg-colorprimario-hex").value.trim() || "#05396C",
      colorAcento: $("#cfg-coloracento-hex").value.trim() || "#00AEEF",
      mostrarPrecios: $("#cfg-mostrarprecios").checked
    };
    await saveConfigApi(nextConfig, "Apariencia guardada ✓");
    renderConfig();
  });

  const backupBtn = $("#download-backup-btn");
  if (backupBtn) {
    backupBtn.addEventListener("click", async () => {
      backupBtn.disabled = true;
      backupBtn.textContent = "Generando respaldo…";
      try {
        const backup = await callAdminApi("/api/export-backup", {});
        const dateTag = new Date().toISOString().slice(0, 10);
        const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `uniformar-backup-${dateTag}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        toast("Copia de seguridad descargada ✓");
      } catch (err) {
        toast(err.message || "No se pudo descargar el respaldo", true, true);
      } finally {
        backupBtn.disabled = false;
        backupBtn.textContent = "⬇ Descargar copia de seguridad (.json)";
      }
    });
  }
}
