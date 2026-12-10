// Finds the real card image for holdings that do not have one yet (sample cards, or cards added by hand).
// It only accepts a match when the set name or the set's card count agrees, so a wrong card is never shown.
// Each holding is tried once; the result (or "no match") is remembered.
import { findByExactName, getCard } from './cards.js';
import { getHoldings, updateHolding } from './store.js';

let running = false;
const num = (s) => { const m = String(s || '').match(/\d+/); return m ? parseInt(m[0], 10) : null; };

async function resolve(h) {
  const [n, d] = String(h.number || '').split('/').map(num);
  if (n == null) return null;
  const same = (await findByExactName(h.name)).filter((c) => num(c.localId) === n).slice(0, 8);
  let best = null, bestScore = 0;
  for (const c of same) {
    const card = await getCard(c.id);
    if (!card.img) continue;
    const official = num(card.number && card.number.split('/')[1]);
    const score = (card.set && h.set && h.set.toLowerCase().includes(card.set.toLowerCase()) ? 2 : 0) + (d != null && official === d ? 1 : 0);
    if (score > bestScore) { best = card; bestScore = score; }
  }
  return best;
}

export async function fillImages(onChange) {
  if (running) return;
  running = true;
  try {
    for (const h of getHoldings().filter((x) => !x.img && !x.imgTried && (x.game || 'pokemon') === 'pokemon' && x.kind !== 'sealed').slice()) {
      try {
        const m = await resolve(h);
        updateHolding(h.id, m ? { img: m.img, dbId: m.id, imgTried: true } : { imgTried: true });
        if (m) onChange();
      } catch (e) { /* offline or blocked: try again next visit */ }
    }
  } finally { running = false; }
}
