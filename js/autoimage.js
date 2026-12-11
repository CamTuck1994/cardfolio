// Finds the real card image for holdings that do not have one yet (sample cards, or cards added by hand).
// It only accepts a match when the set name or the set's card count agrees, so a wrong card is never shown.
// Each holding is tried once; the result (or "no match") is remembered.
import { findByExactName, getCard } from './cards.js';
import { findProduct } from './catalog.js';
import { getHoldings, getHolding, updateHolding } from './store.js';

let running = false;
const num = (s) => { const m = String(s || '').match(/\d+/); return m ? parseInt(m[0], 10) : null; };

// "Lugia V (Alternate Full Art)", "Charizard (39)" and "Pikachu - 131" are tracker labels, not card names.
export const cleanName = (n) => String(n || '').replace(/\s*\((?:[^()]*)\)\s*/g, ' ').replace(/\s+-\s+\d+\s*$/, '').replace(/\s+/g, ' ').trim();
const loose = (s) => String(s || '').toLowerCase().replace(/^sv:?\s*/, '').replace(/[^a-z0-9]+/g, ' ').trim();
const setAgrees = (mine, theirs) => { const a = loose(mine), b = loose(theirs); return !!a && !!b && (a.includes(b) || b.includes(a)); };

async function pick(h, list, n, d) {
  let best = null, bestScore = 0;
  for (const c of list.filter((c) => num(c.localId) === n).slice(0, 8)) {
    const card = await getCard(c.id);
    if (!card.img) continue;
    const official = num(card.number && card.number.split('/')[1]);
    const score = (setAgrees(h.set, card.set) ? 2 : 0) + (d != null && official === d ? 1 : 0);
    if (score > bestScore) { best = card; bestScore = score; }
  }
  return best;
}
async function resolve(h) {
  const [n, d] = String(h.number || '').split('/').map(num);
  if (n == null) return null;
  const name = cleanName(h.name);
  if (!name) return null;
  const exact = await pick(h, await findByExactName(name), n, d);
  if (exact) return exact;
  return pick(h, await findByExactName(name, undefined, true), n, d);
}

// Two passes. 1) The catalogue (instant, covers Japanese cards, sealed products and other games) gives every card a picture.
// 2) For English Pokémon, the card database upgrades it to a sharper picture and links the card for live prices.
export async function fillImages(onChange) {
  if (running) return;
  running = true;
  let timer = null, dirty = false;
  const changed = () => { dirty = true; if (!timer) timer = setTimeout(() => { timer = null; if (dirty) { dirty = false; onChange(); } }, 400); };
  try {
    for (const h of getHoldings().filter((x) => !x.img && !x.tcgp && !x.tcgpTried).slice()) {
      if (!getHolding(h.id)) continue;
      try {
        const m = await findProduct(h);
        updateHolding(h.id, m ? { tcgp: m.id, tcgpSlug: m.slug, tcgpTried: true } : { tcgpTried: true });
        if (m) changed();
      } catch (e) { /* catalogue unavailable: try again next visit */ }
    }
    for (const h of getHoldings().filter((x) => !x.img && !x.imgTried && (x.game || 'pokemon') === 'pokemon' && x.kind !== 'sealed' && x.lang !== 'ja').slice()) {
      if (!getHolding(h.id)) continue;
      try {
        const m = await resolve(h);
        updateHolding(h.id, m ? { img: m.img, dbId: m.id, imgTried: true } : { imgTried: true });
        if (m) changed();
      } catch (e) { /* offline or blocked: try again next visit */ }
    }
  } finally { running = false; if (timer) { clearTimeout(timer); timer = null; } if (dirty) onChange(); }
}
