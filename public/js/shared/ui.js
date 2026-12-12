export const $ = (sel, root) => (root || document).querySelector(sel);
export const $$ = (sel, root) => [...(root || document).querySelectorAll(sel)];

export function toast(msg, isError = false, longer = false) {
  const t = $("#toast");
  if (!t) return;
  t.textContent = msg;
  t.className = "toast show" + (isError ? " error" : "");
  clearTimeout(t._hideTimer);
  t._hideTimer = setTimeout(() => {
    t.className = "toast";
  }, longer ? 7500 : 3200);
}
