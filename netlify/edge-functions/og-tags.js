const BOT_UA = /whatsapp|facebookexternalhit|facebot|instagram|twitterbot|telegrambot|slackbot|linkedinbot|discordbot|pinterest|applebot|googlebot|bingbot/i;

const TALLE_ALIASES = {
  "2XS": "XXS", XXS: "XXS", XS: "XS", S: "S", M: "M", L: "L", XL: "XL",
  XXL: "2XL", "2XL": "2XL", XXXL: "3XL", "3XL": "3XL", XXXXL: "4XL", "4XL": "4XL",
  XXXXXL: "5XL", "5XL": "5XL", XXXXXXL: "6XL", "6XL": "6XL", "7XL": "7XL"
};

function canonTalle(raw) {
  const t = String(raw || "").trim();
  if (!t) return "";
  const compact = t.toUpperCase().replace(/[\s-]+/g, "");
  return TALLE_ALIASES[compact] || t;
}

function escAttr(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatARS(num) {
  const n = Math.round(Number(num) || 0);
  return "$" + n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function absoluteImage(origin, rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  if (rawUrl.startsWith("data:")) return "";
  if (rawUrl.startsWith("http://") || rawUrl.startsWith("https://")) return rawUrl;
  if (rawUrl.startsWith("/")) return origin + rawUrl;
  return origin + "/" + rawUrl;
}

export default async function handler(request, context) {
  const response = await context.next();

  try {
    const ua = request.headers.get("user-agent") || "";
    const url = new URL(request.url);
    const prodId = url.searchParams.get("p") || "";
    const talleRaw = url.searchParams.get("talle") || "";
    const talle = canonTalle(talleRaw);

    // Solo reescribir para bots de vista previa (WhatsApp, Instagram, etc.)
    // así no sumamos ni 1 ms de latencia a los visitantes humanos.
    if (!BOT_UA.test(ua)) {
      return response;
    }

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) {
      return response;
    }

    const apiRes = await fetch(`${url.origin}/api/data`, {
      headers: { "Accept": "application/json" }
    });
    if (!apiRes.ok) return response;
    const data = await apiRes.json();

    const cfg = data.config || {};
    const products = Array.isArray(data.products) ? data.products : [];
    const storeName = cfg.nombreTienda || "UniformAR";
    const defaultImg = absoluteImage(url.origin, cfg.bannerDataUrl) || `${url.origin}/images/logo-stacked.png`;

    let title = `${storeName} · Ambos y uniformes de salud`;
    let description = cfg.descripcion || "Ambos y uniformes profesionales para salud con stock real por talle.";
    let image = defaultImg;

    if (prodId) {
      const prod = products.find((p) => p.id === prodId);
      if (prod) {
        const tallesAvail = (prod.talles || []).filter((t) => Number(t.stock) > 0);
        const prices = tallesAvail.map((t) => Number(t.precio) || 0).filter((v) => v > 0);
        const minP = prices.length ? Math.min(...prices) : 0;
        const pricePart = cfg.mostrarPrecios !== false && minP > 0 ? ` · ${formatARS(minP)}` : "";

        title = `${prod.nombre}${pricePart} | ${storeName}`;
        const sizesTxt = tallesAvail.length
          ? `Talles disponibles: ${tallesAvail.map((t) => t.talle).join(", ")}.`
          : "Consultar reposición por WhatsApp.";
        const telaTxt = prod.tela ? ` Tela: ${prod.tela}.` : "";
        description = `${sizesTxt}${telaTxt} Mirá fotos y consultá directo por WhatsApp.`;

        const firstImg = absoluteImage(url.origin, (prod.imagenes && prod.imagenes[0]) || "");
        if (firstImg) image = firstImg;
      }
    } else if (talle) {
      const matching = products.filter((p) =>
        (p.talles || []).some((t) => canonTalle(t.talle).toUpperCase() === talle.toUpperCase() && Number(t.stock) > 0)
      );
      const count = matching.length;
      title = count > 0
        ? `Ambos disponibles en Talle ${talle} (${count} modelos) · ${storeName}`
        : `Talle ${talle} · ${storeName}`;
      description = count > 0
        ? `Mirá los ${count} modelos con stock real en talle ${talle}, precios actualizados y fotos. Consultá por WhatsApp.`
        : `Catálogo online con stock real por talle. Consultanos por WhatsApp por reposición en talle ${talle}.`;

      const sampleProd = matching.find((p) => p.imagenes && p.imagenes[0]);
      const sampleImg = sampleProd ? absoluteImage(url.origin, sampleProd.imagenes[0]) : "";
      if (sampleImg) image = sampleImg;
    }

    let html = await response.text();
    const ogBlock = [
      `<meta property="og:type" content="website">`,
      `<meta property="og:site_name" content="${escAttr(storeName)}">`,
      `<meta property="og:url" content="${escAttr(url.toString())}">`,
      `<meta property="og:title" content="${escAttr(title)}">`,
      `<meta property="og:description" content="${escAttr(description)}">`,
      `<meta property="og:image" content="${escAttr(image)}">`,
      `<meta name="twitter:card" content="summary_large_image">`,
      `<meta name="twitter:title" content="${escAttr(title)}">`,
      `<meta name="twitter:description" content="${escAttr(description)}">`,
      `<meta name="twitter:image" content="${escAttr(image)}">`
    ].join("\n");

    html = html.replace(/<title>[^<]*<\/title>/i, `<title>${escAttr(title)}</title>`);
    if (html.includes("<!-- OG_TAGS -->")) {
      html = html.replace("<!-- OG_TAGS -->", ogBlock);
    } else {
      html = html.replace(/<\/head>/i, `${ogBlock}\n</head>`);
    }

    const headers = new Headers(response.headers);
    headers.set("Content-Type", "text/html; charset=utf-8");
    headers.set("Cache-Control", "public, max-age=0, must-revalidate");
    return new Response(html, { status: response.status, headers });
  } catch (_err) {
    return response;
  }
}
