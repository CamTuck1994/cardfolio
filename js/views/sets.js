// Set completion: for each set you own cards from, which cards you have, which are missing, and what the missing ones cost.
import { el, kana, gbp } from '../ui.js';
import { getHoldings, addWish, getWishlist } from '../store.js';
import { load as loadCatalog, slugsFor, tcgpUrls, validTcgp } from '../catalog.js';
import { load as loadPrices, pickPrice } from '../catalogPrices.js';
import { fxRate } from '../fx.js';
import { cardArt } from '../cardart.js';
import { loadLogos, setLogo } from '../setlogos.js';

const numOrder = (n) => { const m = String(n || '').match(/\d+/); return m ? parseInt(m[0], 10) : 1e9; };
const query = () => new URLSearchParams(location.hash.split('?')[1] || '');

// Which catalogue file and group does a holding belong to?
async function locate(h, cache) {
  const slugs = h.tcgpSlug ? [h.tcgpSlug] : slugsFor(h);
  for (const slug of slugs) {
    let idx = cache.get(slug);
    if (!idx) { try { idx = await loadCatalog(slug); } catch (e) { continue; } cache.set(slug, idx); }
    const it = idx.byId.get(h.tcgp);
    if (it) return { slug, gi: it.gi, id: it.id };
  }
  return null;
}
// Cards of a set: numbered products only, so booster boxes and accessories do not count as "missing cards".
const cardsOf = (idx, gi) => (idx.byGroup.get(gi) || []).filter((c) => c.num).sort((a, b) => numOrder(a.num) - numOrder(b.num) || a.num.localeCompare(b.num));

async function prices(slug) {
  try { const [file, rate] = await Promise.all([loadPrices(slug), fxRate('usd')]); return { file, rate }; } catch (e) { return null; }
}
const cost = (p, id) => { if (!p) return null; const r = pickPrice(p.file, id, ''); return r ? r.usd * p.rate : null; };

function wishBtn(c, slug) {
  const on = () => getWishlist().some((w) => w.tcgp === c.id && w.tcgpSlug === slug);
  const b = el('button', { type: 'button', class: 'quiet wishbtn', text: on() ? 'On wishlist' : 'Add to wishlist', 'aria-label': (on() ? 'On wishlist: ' : 'Add to wishlist: ') + c.name });
  b.addEventListener('click', () => { addWish({ name: c.name.replace(/\s+-\s+[\w/-]*\d[\w/-]*$/, ''), set: c.group, number: c.num, game: /^pokemon/.test(slug) ? 'pokemon' : /^dbs/.test(slug) ? 'dbs' : slug, tcgp: c.id, tcgpSlug: slug }); b.textContent = 'On wishlist'; });
  return b;
}

// The sets you own cards from: [{ slug, gi, name, have, total }]. Used by the Sets page and the dashboard.
export async function ownedSets(cache = new Map()) {
  const owned = new Map();                                       // "slug:gi" -> Set of product ids
  for (const h of getHoldings()) {
    if (h.sample || h.kind === 'sealed' || !validTcgp(h.tcgp)) continue;
    const loc = await locate(h, cache);
    if (!loc) continue;
    const k = loc.slug + ':' + loc.gi;
    (owned.get(k) || owned.set(k, new Set()).get(k)).add(loc.id);
  }
  const rows = [];
  for (const [k, ids] of owned) {
    const [slug, gi] = [k.split(':')[0], Number(k.split(':')[1])];
    const cards = cardsOf(cache.get(slug), gi);
    if (!cards.length) continue;
    rows.push({ slug, gi, name: cards[0].group, have: cards.filter((c) => ids.has(c.id)).length, total: cards.length });
  }
  return rows;
}

export default function sets(root) {
  const wrap = el('div');
  root.append(wrap);
  const cache = new Map();
  let dead = false;

  async function list() {
    wrap.replaceChildren(el('div', { class: 'page-head' }, el('div', null, el('h1', null, 'Sets', kana('セット')), el('p', { class: 'sub', text: 'See how close you are to finishing each set, and what the missing cards would cost.' }))),
      el('p', { class: 'muted', text: 'Working out your sets…' }));
    const rows = await ownedSets(cache); if (dead) return;
    rows.sort((a, b) => b.have / b.total - a.have / a.total || b.have - a.have);
    const logos = await loadLogos(); if (dead) return;
    wrap.replaceChildren(el('div', { class: 'page-head' }, el('div', null, el('h1', null, 'Sets', kana('セット')), el('p', { class: 'sub', text: 'See how close you are to finishing each set, and what the missing cards would cost.' }))),
      rows.length ? el('div', { class: 'stack' }, rows.map((r) => {
        const pc = Math.round((r.have / r.total) * 100);
        return el('a', { class: 'setrow panel', href: '#/sets?slug=' + r.slug + '&g=' + r.gi, 'data-set': r.name },
          el('div', { class: 'setname' }, setLogo(r.slug, r.name, logos), el('strong', { text: r.name }), el('span', { class: 'muted small', text: r.have + ' of ' + r.total + ' cards (' + pc + '%)' })),
          el('div', { class: 'progress', role: 'img', 'aria-label': pc + ' percent complete' }, el('i', { style: 'width:' + pc + '%' })));
      })) : el('div', { class: 'panel' }, el('p', { text: 'No sets to show yet.' }), el('p', { class: 'muted small', text: 'Sets appear once your cards are matched to the card database. Import or add cards in the portfolio, then come back.' })));
  }

  async function detail(slug, gi) {
    wrap.replaceChildren(el('p', { class: 'crumb' }, el('a', { href: '#/sets', text: 'All sets' })), el('p', { class: 'muted', text: 'Loading the set…' }));
    let idx;
    try { idx = cache.get(slug) || await loadCatalog(slug); cache.set(slug, idx); } catch (e) { wrap.replaceChildren(el('p', null, 'Could not load this set. ', el('a', { href: '#/sets', text: 'Back to all sets' }))); return; }
    const cards = cardsOf(idx, gi);
    if (!cards.length) { wrap.replaceChildren(el('p', null, 'Set not found. ', el('a', { href: '#/sets', text: 'Back to all sets' }))); return; }
    const mine = new Map();                                        // product id -> quantity owned
    for (const h of getHoldings()) { if (!h.sample && h.kind !== 'sealed' && validTcgp(h.tcgp)) { const loc = await locate(h, cache); if (loc && loc.slug === slug && loc.gi === gi) mine.set(loc.id, (mine.get(loc.id) || 0) + (h.qty || 1)); } }
    if (dead) return;
    const p = await prices(slug); if (dead) return;
    const missing = cards.filter((c) => !mine.has(c.id));
    const priced = missing.map((c) => cost(p, c.id)).filter((v) => v != null);
    const total = priced.reduce((a, b) => a + b, 0);
    const have = cards.length - missing.length, pc = Math.round((have / cards.length) * 100);
    let only = false;
    const grid = el('div', { class: 'cardgrid setgrid' });
    const toggle = el('button', { type: 'button', class: 'btn', 'aria-pressed': 'false', text: 'Show missing only' });
    const draw = () => {
      toggle.setAttribute('aria-pressed', String(only)); toggle.textContent = only ? 'Show all cards' : 'Show missing only';
      grid.replaceChildren(...cards.filter((c) => !only || !mine.has(c.id)).map((c) => {
        const own = mine.has(c.id), v = cost(p, c.id);
        const img = el('img', { src: tcgpUrls(c.id)[1], alt: '', loading: 'lazy', decoding: 'async' });
        img.addEventListener('error', () => img.replaceWith(cardArt(String(c.id) + c.name)));
        return el('div', { class: 'ctile setcard ' + (own ? 'own' : 'miss'), 'data-id': String(c.id), 'aria-label': c.name + ', ' + (own ? 'you have this card' : 'missing') },
          el('div', { class: 'art' }, img),
          el('div', { class: 'tmeta' }, el('span', { class: 'tname', text: c.name }), el('span', { class: 'tset', text: '#' + c.num })),
          el('div', { class: 'tfoot' }, el('span', { class: 'pill ' + (own ? 'pass' : 'none'), text: own ? 'Owned' + (mine.get(c.id) > 1 ? ' ×' + mine.get(c.id) : '') : 'Missing' }), v != null ? el('span', { class: 'muted small', text: gbp(v) }) : null),
          own ? null : wishBtn(c, slug));
      }));
    };
    toggle.addEventListener('click', () => { only = !only; draw(); });
    draw();
    wrap.replaceChildren(
      el('p', { class: 'crumb' }, el('a', { href: '#/sets', text: 'All sets' })),
      el('div', { class: 'page-head' }, el('div', { class: 'sethead' }, setLogo(slug, cards[0].group, await loadLogos()), el('div', null, el('h1', { text: cards[0].group }), el('p', { class: 'sub', text: have + ' of ' + cards.length + ' cards (' + pc + '%)' })))),
      el('div', { class: 'stat-tiles' },
        el('div', { class: 'stat' }, el('span', { class: 'lbl', text: 'Cards owned' }), el('span', { class: 'val', id: 'set-have', text: have + ' / ' + cards.length })),
        el('div', { class: 'stat' }, el('span', { class: 'lbl', text: 'Cost to complete' }), el('span', { class: 'val', id: 'set-cost', text: p ? gbp(total) : 'Unavailable' }),
          el('span', { class: 'muted small', text: !p ? 'Prices could not be loaded.' : priced.length < missing.length ? 'Based on ' + priced.length + ' of ' + missing.length + ' missing cards that have a price.' : 'Near-mint market prices for the ' + missing.length + ' missing cards.' }))),
      el('div', { class: 'progress big', role: 'img', 'aria-label': pc + ' percent complete' }, el('i', { style: 'width:' + pc + '%' })),
      el('div', { class: 'rangebar' }, toggle),
      grid);
  }

  const q = query();
  if (q.get('slug') && q.get('g') != null) detail(q.get('slug'), Number(q.get('g'))); else list();
  return () => { dead = true; };
}
