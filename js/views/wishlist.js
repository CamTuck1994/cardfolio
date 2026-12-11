import { el, kana, gbp, GAMES } from '../ui.js';
import { getWishlist, addWish, updateWish, removeWish } from '../store.js';
import { searchCatalog, tcgpUrls } from '../catalog.js';
import { wishlistStatus } from '../wishlist.js';
import { cardArt } from '../cardart.js';

export default function wishlist(root) {
  const wrap = el('div');
  root.append(wrap);
  let dead = false;
  const game = el('select', { id: 'w-game', 'aria-label': 'Game' }, Object.entries(GAMES).filter(([id]) => id !== 'other').map(([id, label]) => el('option', { value: id, text: label })));
  const q = el('input', { id: 'w-q', type: 'search', placeholder: 'Search for a card or product to want', 'aria-label': 'Search for a card', autocomplete: 'off' });
  const results = el('div', { class: 'stack', 'aria-live': 'polite' });
  const listHost = el('div', { class: 'stack' });

  const search = async () => {
    results.replaceChildren(el('p', { class: 'muted small', text: 'Searching…' }));
    let res = []; try { res = await searchCatalog({ game: game.value, kind: 'raw' }, q.value); } catch (e) { /* offline */ }
    if (dead) return;
    if (!res.length) { results.replaceChildren(el('p', { class: 'muted small', text: q.value.trim() ? 'Nothing found. Try fewer words.' : 'Type a name first.' })); return; }
    results.replaceChildren(...res.map((r) => el('button', { type: 'button', class: 'pick', 'data-id': String(r.id), onclick: () => {
      const added = addWish({ name: r.name.replace(/\s+-\s+[\w/-]*\d[\w/-]*$/, ''), set: r.group, number: r.num, game: game.value, tcgp: r.id, tcgpSlug: r.slug });
      results.replaceChildren(el('p', { class: 'muted small', text: added ? 'Added ' + r.name + ' to your wishlist.' : r.name + ' is already on your wishlist.' }));
      draw();
    } }, el('img', { src: tcgpUrls(r.id)[1], alt: '', width: 40, loading: 'lazy' }), el('span', null, el('strong', { text: r.name }), el('span', { class: 'sub', text: r.group + (r.num ? ', #' + r.num : '') })))));
  };
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); search(); } });

  async function draw() {
    const list = getWishlist();
    if (!list.length) { listHost.replaceChildren(el('div', { class: 'panel' }, el('p', { text: 'Your wishlist is empty.' }), el('p', { class: 'muted small', text: 'Search above, or press "Add to wishlist" on a missing card in Sets.' }))); return; }
    listHost.replaceChildren(el('p', { class: 'muted', text: 'Checking prices…' }));
    const rows = await wishlistStatus(); if (dead) return;
    rows.sort((a, b) => b.reached - a.reached || a.w.name.localeCompare(b.w.name));
    const hit = rows.filter((r) => r.reached).length;
    listHost.replaceChildren(...[
      hit ? el('p', { class: 'note alert-hit', role: 'status', text: hit + (hit === 1 ? ' card is' : ' cards are') + ' at or below your target price.' }) : null,
      rows.some((r) => r.price == null) ? el('p', { class: 'muted small', text: 'Some prices could not be loaded, so those cards cannot be checked against your target.' }) : null,
      ...rows.map(({ w, price, reached }) => {
        const img = el('img', { src: tcgpUrls(w.tcgp)[1], alt: '', width: 56, loading: 'lazy' });
        img.addEventListener('error', () => img.replaceWith(cardArt(String(w.tcgp) + w.name)));
        const target = el('input', { type: 'number', min: '0', step: '0.01', inputmode: 'decimal', value: w.target == null ? '' : String(w.target), 'aria-label': 'Target price for ' + w.name, class: 'wtarget' });
        target.addEventListener('change', () => { updateWish(w.id, { target: target.value === '' ? null : Math.max(0, Number(target.value)) }); draw(); });
        return el('div', { class: 'panel wrow', 'data-wish': w.name },
          el('span', { class: 'wimg' }, img),
          el('div', { class: 'wname' }, el('strong', { text: w.name }), el('span', { class: 'muted small', text: w.set + (w.number ? ', #' + w.number : '') })),
          el('div', { class: 'wprice' }, el('span', { class: 'v', text: price != null ? gbp(price) : 'No price' }), el('span', { class: 'pill ' + (reached ? 'pass' : 'none'), text: reached ? 'At target' : w.target > 0 && price != null ? gbp(price - w.target) + ' above' : 'No target' })),
          el('label', { class: 'wt' }, el('span', { class: 'muted small', text: 'Target £' }), target),
          el('button', { type: 'button', class: 'quiet', text: 'Remove', 'aria-label': 'Remove ' + w.name, onclick: () => { removeWish(w.id); draw(); } }));
      })].filter(Boolean));
  }

  wrap.append(el('div', { class: 'page-head' }, el('div', null, el('h1', null, 'Wishlist', kana('欲しい')), el('p', { class: 'sub', text: 'Cards you want, with the price you would pay. Prices are TCGplayer market guides, checked when you open the app.' }))),
    el('section', { class: 'panel stack' }, el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, game, q, el('button', { type: 'button', class: 'btn', text: 'Search', onclick: search })), results),
    listHost);
  draw();
  return () => { dead = true; };
}
