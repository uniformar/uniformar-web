const NO_CACHE_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  "Pragma": "no-cache",
  "Expires": "0"
};

function json(statusCode, payload, extraHeaders) {
  return {
    statusCode,
    headers: { ...NO_CACHE_HEADERS, ...(extraHeaders || {}) },
    body: JSON.stringify(payload)
  };
}

function err(statusCode, message, detail) {
  const payload = { error: message };
  if (detail) payload.detail = String(detail);
  return json(statusCode, payload);
}

function parseBody(event) {
  try {
    return { ok: true, body: JSON.parse(event.body || "{}") };
  } catch (e) {
    return { ok: false, response: err(400, "JSON inválido") };
  }
}

function requireMethod(event, method) {
  if (event.httpMethod !== method) {
    return { statusCode: 405, body: "Method not allowed" };
  }
  return null;
}

module.exports = { json, err, parseBody, requireMethod, NO_CACHE_HEADERS };
