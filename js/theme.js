const KEY = 'cardfolio.theme';

export function getTheme() {
  try { return localStorage.getItem(KEY) || 'system'; } catch (e) { return 'system'; }
}
export function setTheme(t) {
  try { localStorage.setItem(KEY, t); } catch (e) { /* ignore */ }
  apply(t);
}
export function apply(t) {
  const root = document.documentElement;
  if (t === 'light' || t === 'dark') root.setAttribute('data-theme', t);
  else root.removeAttribute('data-theme');
}
export function initTheme() { apply(getTheme()); }
