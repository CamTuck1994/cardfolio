// Image matching from the card catalogue in data/catalog/ (built weekly from TCGCSV, a free copy of TCGplayer's catalogue).
// Covers Japanese Pokémon, sealed products and other games. matchHolding() is pure so it can be tested on real data.
const BASE = typeof document !== 'undefined' ? new URL('../data/catalog/', import.meta.url).href : '';

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
// "Squirtle - 007/165 (Poke Ball Pattern)", "Lugia V (Alternate Full Art)" and "Pikachu - 131" all reduce to the bare card name.
export const baseKey = (n) => norm(String(n || '').replace(/\([^()]*\)/g, ' ').replace(/\s+-\s+[A-Za-z-]*\d[\w-]*(?:\/[\w-]+)?\s*$/, ''));
export const fullKey = (n) => norm(String(n || '').replace(/\(JP\)/gi, ''));
export const numKey = (n) => { const s = String(n || '').trim().toUpperCase().split('/')[0]; return s ? s.replace(/([A-Z-]*)0+(?=\d)/, '$1') : ''; };
const STOP = new Set(['the', 'and', 'of', 'pokemon', 'card', 'game', 'series', 'sv', 'swsh', 'sm', 'xy', 'japanese', 'jp', 'set', 'promo', 'promos', 'cards']);
const tokCache = new Map();
const toks = (s) => { s = String(s || ''); let t = tokCache.get(s); if (!t) { t = new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length > 1 && !STOP.has(x))); tokCache.set(s, t); } return t; };
function sim(a, b) {
  const A = toks(a), B = toks(b);
  if (!A.size || !B.size) return 0;
  let n = 0; A.forEach((t) => { if (B.has(t)) n++; });
  return n / Math.min(A.size, B.size);
}
const NOISE = /pattern|reverse|prerelease|staff|stamp|league|promo stamp|jumbo|case|bundle|code card/i;

export function slugsFor(h) {
  const g = h.game || 'pokemon';
  if (g === 'pokemon') return h.lang === 'ja' ? ['pokemon-japan', 'pokemon'] : ['pokemon', 'pokemon-japan'];
  return { cyberpunk: ['cyberpunk'], dbs: ['dbs-fusion', 'dbs-ccg'], lorcana: ['lorcana'], onepiece: ['onepiece'], fab: ['fab'], mtg: ['mtg'], yugioh: ['yugioh'], digimon: ['digimon'], swu: ['swu'] }[g] || [];
}

export function indexCatalog(data) {
  const byBase = new Map(), byFull = new Map(), byNum = new Map(), byId = new Map(), byGroup = new Map(), all = [];
  for (const it of data.items) {
    const o = { id: it[0], gi: it[1], group: data.groups[it[1]], name: it[2], num: it[3], img: it[4] };
    if (!o.img) continue;
    all.push(o); byId.set(o.id, o); (byGroup.get(o.gi) || byGroup.set(o.gi, []).get(o.gi)).push(o);
    if (o.num) { const k = numKey(o.num); (byNum.get(k) || byNum.set(k, []).get(k)).push(o); }
    const b = baseKey(o.name); (byBase.get(b) || byBase.set(b, []).get(b)).push(o);
    const f = fullKey(o.name); (byFull.get(f) || byFull.set(f, []).get(f)).push(o);
  }
  return { byBase, byFull, byNum, byId, byGroup, all };
}

// Returns the product id of the best match in one indexed category, or null.
export function matchItem(h, idx) {
  const hasNum = h.number && h.number !== '-';
  const zero = (n) => String(n).toUpperCase().replace(/\s/g, '').split('/').map((p) => p.replace(/([A-Z-]*)0+(?=\d)/, '$1')).join('/');
  const score = (c) => sim(h.set, c.group) * 2 + (hasNum && zero(c.num) === zero(h.number) ? 1.5 : 0) - (NOISE.test(c.name) && !NOISE.test(h.name) ? 1 : 0);
  const best = (list) => list.reduce((b, c) => (!b || score(c) > score(b) ? c : b), null);
  const base = idx.byBase.get(baseKey(h.name)) || [];
  if (hasNum) {
    // A wrong picture is worse than none, so with a number we only accept a card that agrees on it.
    const hn = numKey(h.number);
    const same = base.filter((c) => numKey(c.num) === hn);
    const exact = same.filter((c) => zero(c.num) === zero(h.number) || sim(h.set, c.group) >= 0.5);
    if (exact.length) return best(exact);
    // Old Japanese cards carry no printed number in the catalogue: accept only with a clearly matching set.
    const unnumbered = base.filter((c) => !c.num && sim(h.set, c.group) >= 0.75);
    if (unnumbered.length && !String(h.number).includes('/')) return best(unnumbered);
    // Trackers sometimes name a card differently (e.g. "Lugia" for "Lugia V - 322/S-P"). Trust the exact number plus a clearly similar set.
    if (String(h.number).includes('/')) {
      let pick = null, bs = 0;
      (idx.byNum.get(hn) || []).forEach((c) => { if (zero(c.num) === zero(h.number)) { const sm = sim(h.set, c.group); if (sm >= 0.6 && sm > bs) { pick = c; bs = sm; } } });
      if (pick) return pick;
    }
    return null;
  }
  // Sealed products and cards with no number: match the full product name, and require a similar set unless the name is unique.
  const full = idx.byFull.get(fullKey(h.name)) || [];
  const fs = full.filter((c) => sim(h.set, c.group) > 0);
  if (fs.length) return best(fs);
  if (h.kind !== 'sealed') {
    const bs = base.filter((c) => sim(h.set, c.group) > 0);
    if (bs.length) return best(bs);
    if (base.length === 1) return base[0];           // the only card with that name in the whole category
  }
  return null;
}
export const matchHolding = (h, idx) => { const m = matchItem(h, idx); return m ? m.id : null; };

export const tcgpUrls = (id) => ['https://tcgplayer-cdn.tcgplayer.com/product/' + id + '_in_1000x1000.jpg', 'https://tcgplayer-cdn.tcgplayer.com/product/' + id + '_200w.jpg'];
export const validTcgp = (id) => Number.isInteger(id) && id > 0;

const cache = new Map();
export async function load(slug) {
  if (!cache.has(slug)) {
    cache.set(slug, fetch(BASE + slug + '.json').then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(indexCatalog)
      .catch((e) => { cache.delete(slug); throw e; }));
  }
  return cache.get(slug);
}
// Resolves a holding to a product id using the catalogue, trying each relevant category.
export async function findProduct(h) {
  for (const slug of slugsFor(h)) {
    let idx;
    try { idx = await load(slug); } catch (e) { continue; }
    const id = matchHolding(h, idx);
    if (id) return { id, slug };
  }
  return null;
}

// Free-text search across the categories that fit a holding, for the "Wrong card?" picker. Needs every word to appear.
export async function searchCatalog(h, text, limit = 12) {
  const words = String(text || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (!words.length) return [];
  const out = [];
  for (const slug of slugsFor(h)) {
    let idx;
    try { idx = await load(slug); } catch (e) { continue; }
    for (const c of idx.all) {
      const hay = (c.name + ' ' + c.group + ' ' + c.num).toLowerCase();
      if (words.every((w) => hay.includes(w))) { out.push({ id: c.id, slug, name: c.name, group: c.group, num: c.num }); if (out.length >= 60) break; }
    }
  }
  const sealed = h.kind === 'sealed';
  // Cards first when the item is a card, products first when it is sealed; shorter names (closer to the search) first.
  out.sort((a, b) => (sealed ? !a.num - !b.num : !!a.num - !!b.num) * -1 || a.name.length - b.name.length);
  return out.slice(0, limit);
}
