export async function apiGet(path) {
  const sep = path.includes("?") ? "&" : "?";
  const res = await fetch(`${path}${sep}t=${Date.now()}`, { cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.detail = data.detail;
    throw err;
  }
  return data;
}

export async function apiPost(path, payload, options = {}) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload || {})
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && typeof options.onUnauthorized === "function") {
      options.onUnauthorized();
    }
    const msg = (data.error || `Error del servidor (HTTP ${res.status})`) +
      (data.detail ? " — " + data.detail : "");
    const err = new Error(msg);
    err.status = res.status;
    err.detail = data.detail;
    throw err;
  }
  return data;
}
