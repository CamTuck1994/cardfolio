// US dollar to pound exchange rate (cached for 12 hours, shared with the price refresh).
const KEY = 'cardfolio.fx.v1';
export async function fxRate(from) {
  let c = {};
  try { c = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { c = {}; }
  if (c[from] && Date.now() - c[from].at < 12 * 3600 * 1000) return c[from].rate;
  const r = await fetch('https://api.frankfurter.dev/v2/rate/' + from + '/gbp');
  if (!r.ok) throw new Error('exchange rate service error ' + r.status);
  const n = Number((await r.json()).rate);
  if (!(n > 0 && n < 10)) throw new Error('unexpected exchange rate');
  c[from] = { rate: n, at: Date.now() };
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { /* ignore */ }
  return n;
}
