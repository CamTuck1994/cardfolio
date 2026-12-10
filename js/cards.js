// Card database lookups (names, sets, numbers, images). Swap this file to change provider.
// Current source: TCGdex, a free open-source card database. Browsers call it directly.
const API = 'https://api.tcgdex.net/v2/en';
const IMG_HOST = 'https://assets.tcgdex.net/';

// Only accept image links that really point at the card image host.
export const safeImg = (u) => (typeof u === 'string' && u.startsWith(IMG_HOST) ? u.replace(/\/(low|high)\.(webp|png|jpg)$/, '') : null);

export async function searchCards(q, signal) {
  const r = await fetch(API + '/cards?name=' + encodeURIComponent(q) + '&pagination:page=1&pagination:itemsPerPage=12', { signal });
  if (!r.ok) throw new Error('The card database answered with an error (' + r.status + ').');
  const list = await r.json();
  if (!Array.isArray(list)) return [];
  return list.filter((c) => c && c.id && c.name).slice(0, 12)
    .map((c) => ({ id: String(c.id), name: String(c.name), localId: c.localId != null ? String(c.localId) : '', img: safeImg(c.image) }));
}

export async function getCard(id, signal) {
  const r = await fetch(API + '/cards/' + encodeURIComponent(id), { signal });
  if (!r.ok) throw new Error('The card database answered with an error (' + r.status + ').');
  const d = await r.json();
  const official = d.set && d.set.cardCount && d.set.cardCount.official;
  return {
    id: String(d.id || id), name: String(d.name || ''), set: d.set && d.set.name ? String(d.set.name) : '',
    number: d.localId != null ? String(d.localId) + (official ? '/' + official : '') : '',
    img: safeImg(d.image)
  };
}

// Exact-name lookup (case-sensitive), used to find the right printing of a card you already hold.
export async function findByExactName(name, signal, partial) {
  const r = await fetch(API + '/cards?name=' + encodeURIComponent((partial ? '' : 'eq:') + name) + '&pagination:page=1&pagination:itemsPerPage=100', { signal });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const list = await r.json();
  return Array.isArray(list) ? list.filter((c) => c && c.id).map((c) => ({ id: String(c.id), localId: c.localId != null ? String(c.localId) : '' })) : [];
}

// Price figures that come with a card in the database: Cardmarket (EUR) and TCGplayer (USD).
export async function getPricing(id, signal) {
  const r = await fetch(API + '/cards/' + encodeURIComponent(id), { signal });
  if (!r.ok) throw new Error('The card database answered with an error (' + r.status + ').');
  const d = await r.json();
  const p = d && !Array.isArray(d) && d.pricing ? d.pricing : null;
  return { cardmarket: p && p.cardmarket ? p.cardmarket : null, tcgplayer: p && p.tcgplayer ? p.tcgplayer : null };
}
