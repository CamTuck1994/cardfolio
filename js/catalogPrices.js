// Daily TCGplayer market prices (US dollars) for Japanese Pokémon, sealed products and other games.
// Built by .github/workflows/prices.yml and saved to the "data" branch, so they are always the newest copy.
import { slugsFor, validTcgp } from './catalog.js';

const URL_BASE = 'https://raw.githubusercontent.com/CamTuck1994/cardfolio/data/prices/';
const cache = new Map();
export async function load(slug) {
  if (!cache.has(slug)) {
    cache.set(slug, fetch(URL_BASE + slug + '.json', { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .catch((e) => { cache.delete(slug); throw e; }));
  }
  return cache.get(slug);
}

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
// A product can have several prices (Normal, Holofoil, 1st Edition...). Choose the one the holding says it is.
export function pickPrice(file, productId, variant) {
  const rows = file && file.p && file.p[productId];
  if (rows && rows.some(([, v]) => !(v > 0 && v < 250000))) return null;           // a corrupt price file must never reach a portfolio total
  if (!rows || !rows.length) return null;
  const named = rows.map(([i, v]) => ({ sub: file.sub[i], usd: v }));
  if (named.length === 1) return named[0];
  const want = norm(variant);
  return (want && named.find((r) => norm(r.sub) === want)) || named.find((r) => r.sub === 'Normal') || named.find((r) => r.sub === 'Holofoil') || named[0];
}

// Returns { usd, sub } or null. Throws only if no price file could be loaded at all.
export async function catalogPrice(h) {
  if (!validTcgp(h.tcgp)) return null;
  const slugs = h.tcgpSlug ? [h.tcgpSlug] : slugsFor(h);
  let loaded = 0, lastErr;
  for (const slug of slugs) {
    try { const f = await load(slug); loaded++; const p = pickPrice(f, h.tcgp, h.variant); if (p) return p; } catch (e) { lastErr = e; }
  }
  if (!loaded && lastErr) throw lastErr;
  return null;
}
