// Small helpers shared by every view. No framework, no build step.
export function el(tag, props, ...kids) {
  const n = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (v === true) n.setAttribute(k, '');
      else n.setAttribute(k, v);
    }
  }
  kids.flat().forEach((c) => {
    if (c == null || c === false) return;
    n.append(c.nodeType ? c : document.createTextNode(String(c)));
  });
  return n;
}

const gbpFmt = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
const gbpFmt0 = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 });
export const gbp = (v) => gbpFmt.format(v);
export const gbp0 = (v) => gbpFmt0.format(v);
export const signed = (v) => (v < 0 ? '-' : '+') + gbpFmt.format(Math.abs(v));
export const pctText = (v) => (v < 0 ? '-' : '+') + Math.abs(v * 100).toFixed(1) + '%';

// Direction is shown by an arrow and a sign as well as colour.
export function deltaEl(amount, fraction, stacked) {
  const flat = Math.abs(amount) < 0.005;
  const up = amount > 0;
  const arrow = flat ? '' : up ? '▲ ' : '▼ ';
  const hasPct = fraction != null && isFinite(fraction);
  const cls = 'delta ' + (flat ? 'flat' : up ? 'up' : 'down');
  if (stacked) {
    return el('span', { class: 'ch' },
      el('span', { class: cls }, arrow + (flat ? gbp(0) : signed(amount))),
      hasPct ? el('span', { class: 'sub', text: pctText(fraction) }) : null);
  }
  const txt = flat ? gbp(0) : signed(amount) + (hasPct ? ' (' + pctText(fraction) + ')' : '');
  return el('span', { class: cls }, arrow + txt);
}

const CONDITIONS = { NM: 'Near mint', LP: 'Lightly played', MP: 'Moderately played', HP: 'Heavily played', DMG: 'Damaged' };
export const conditionName = (c) => CONDITIONS[c] || c;
export const CONDITION_ORDER = ['NM', 'LP', 'MP', 'HP', 'DMG'];
export const COMPANIES = ['PSA', 'ACE', 'BGS', 'CGC', 'TAG', 'SGC'];

export function variantLabel(h) {
  if (h.kind === 'sealed') return 'Sealed';
  return h.kind === 'graded' ? h.company + ' ' + h.grade : 'Raw ' + h.condition;
}
export const kana = (t) => el('span', { class: 'kana', 'aria-hidden': 'true', text: t });
export const GAMES = { pokemon: 'Pokémon', mtg: 'Magic: The Gathering', yugioh: 'Yu-Gi-Oh!', onepiece: 'One Piece', lorcana: 'Disney Lorcana', fab: 'Flesh and Blood', dbs: 'Dragon Ball', cyberpunk: 'Cyberpunk', digimon: 'Digimon', swu: 'Star Wars: Unlimited', other: 'Other' };
export const gameId = (h) => h.game || 'pokemon';
export const gameLabel = (h) => (gameId(h) === 'other' && h.gameName ? h.gameName : GAMES[gameId(h)] || 'Other');

export function shortDate(d) {
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function uid() {
  return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'h' + Date.now() + Math.random().toString(16).slice(2);
}

// Native dialog with a standard header. Returns { dlg, body, close }.
export function openDialog(title, bodyNode, onClose) {
  const dlg = el('dialog');
  const close = () => { dlg.close(); };
  const head = el('div', { class: 'dlg-head' },
    el('h2', { text: title }),
    el('button', { class: 'x quiet', type: 'button', 'aria-label': 'Close', onclick: close, text: 'Close' }));
  dlg.append(el('div', { class: 'dlg' }, head, bodyNode));
  dlg.addEventListener('close', () => { if (onClose) onClose(); dlg.remove(); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  document.body.append(dlg);
  dlg.showModal();
  return { dlg, close };
}
