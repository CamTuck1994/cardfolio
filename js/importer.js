// Import cards from a CSV file (built around Collectr's export, tolerant of other trackers).
// parseCsv and mapRows are pure so they can be tested without the page.
import { el, gbp, openDialog, conditionName } from './ui.js';
import { addHolding, removeSample, hasSample } from './store.js';

// Own copy of the exchange-rate lookup, so this file does not depend on a newer livePrices.js
// being loaded (browsers can briefly mix old and new cached files).
const FX_KEY = 'cardfolio.fx.v1';
async function fxRate(from) {
  let c = {};
  try { c = JSON.parse(localStorage.getItem(FX_KEY)) || {}; } catch (e) { c = {}; }
  if (c[from] && Date.now() - c[from].at < 12 * 3600 * 1000) return c[from].rate;
  const r = await fetch('https://api.frankfurter.dev/v2/rate/' + from + '/gbp');
  if (!r.ok) throw new Error('exchange rate service error ' + r.status);
  const n = Number((await r.json()).rate);
  if (!(n > 0 && n < 10)) throw new Error('unexpected exchange rate');
  c[from] = { rate: n, at: Date.now() };
  try { localStorage.setItem(FX_KEY, JSON.stringify(c)); } catch (e) { /* ignore */ }
  return n;
}

export function parseCsv(text) {
  text = String(text || '').replace(/^﻿/, '');
  const first = text.split(/\r?\n/, 1)[0] || '';
  const delim = [',', ';', '\t'].map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}

const norm = (s) => String(s || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]/g, '');
const SEALED = /\b(box|booster|bundle|elite trainer|etb|tin|display|case|blister|sealed)\b/i;
const GAME_WORDS = [['pokemon', /pok[eé]mon/i], ['mtg', /magic|mtg/i], ['yugioh', /yu-?gi-?oh/i], ['onepiece', /one piece/i], ['lorcana', /lorcana/i], ['fab', /flesh and blood/i], ['dbs', /dragon ball/i], ['cyberpunk', /cyberpunk/i], ['digimon', /digimon/i], ['swu', /star wars:? unlimited/i]];
function gameFromCategory(cat) {
  if (!cat) return { game: 'pokemon' };
  for (const [id, re] of GAME_WORDS) if (re.test(cat)) return { game: id };
  return { game: 'other', gameName: cat };
}
const GRADERS = ['PSA', 'ACE', 'BGS', 'CGC', 'TAG', 'SGC'];

function conditionCode(v) {
  const s = String(v || '').trim().toLowerCase();
  if (!s) return { code: 'NM' };
  if (/^(nm|near ?mint|mint|nm\/m|near mint\/mint|gem)/.test(s)) return { code: 'NM' };
  if (/^(lp|light|slightly|excellent|ex$)/.test(s)) return { code: 'LP' };
  if (/^(mp|moderate|played|good|very good)/.test(s)) return { code: 'MP' };
  if (/^(hp|heav|poor)/.test(s)) return { code: 'HP' };
  if (/^(dmg|damaged)/.test(s)) return { code: 'DMG' };
  return { code: 'NM', warn: 'condition "' + v + '" not recognised, treated as Near Mint' };
}
function money(v) {
  const s = String(v == null ? '' : v).trim();
  if (!s) return null;
  const n = Number(s.replace(/[^0-9.,-]/g, '').replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}

// Returns { cards, skipped:[{line, name, reason}], notes:[string] }. Money is multiplied by `rate` (to pounds).
export function mapRows(rows, rate) {
  const out = { cards: [], skipped: [], notes: [] };
  if (!rows.length) { out.notes.push('The file is empty.'); return out; }
  const head = rows[0].map(norm);
  const find = (...names) => { for (const n of names) { const i = head.findIndex((h) => h === n); if (i >= 0) return i; } return -1; };
  const findStart = (p) => head.findIndex((h) => h.startsWith(p));
  const col = {
    name: find('productname', 'cardname', 'name', 'title'), set: find('set', 'setname', 'expansion'),
    num: find('cardnumber', 'number', 'no', 'cardno'), variant: find('variance', 'variant', 'printing', 'finish'),
    cond: find('cardcondition', 'condition'), grade: find('grade', 'grading'), company: find('grader', 'company', 'gradingcompany'),
    qty: find('quantity', 'qty', 'count', 'totalquantity'), paid: find('averagecostpaid', 'costpaid', 'pricepaid', 'paid', 'purchaseprice', 'cost'),
    market: (() => { const i = findStart('marketprice'); return i >= 0 ? i : find('price', 'value', 'currentprice'); })(), cat: find('category', 'game')
  };
  if (col.name < 0) { out.notes.push('No card name column was found. Expected a column called "Product Name" or "Name".'); return out; }
  if (col.qty < 0) out.notes.push('No quantity column was found, so every row counts as 1 card.');
  if (col.paid < 0) out.notes.push('No "paid" column was found, so every card shows £0 paid.');
  const get = (r, i) => (i >= 0 && r[i] != null ? String(r[i]).trim() : '');
  let noPaid = 0, noPrice = 0;
  rows.slice(1).forEach((r, k) => {
    const line = k + 2, name = get(r, col.name);
    const skip = (reason) => out.skipped.push({ line, name: name || '(no name)', reason });
    if (!name) return skip('no card name');
    const cat = get(r, col.cat);
    let qty = 1;
    if (col.qty >= 0) { qty = Number(get(r, col.qty)); if (get(r, col.qty) === '' ) qty = 1; if (!Number.isFinite(qty) || qty < 1) return skip('quantity is ' + (get(r, col.qty) || 'missing') + (qty === 0 ? ' (sold?)' : '')); qty = Math.floor(qty); }
    const gm = gameFromCategory(cat);
    const sealed = SEALED.test(name);
    let kind = sealed ? 'sealed' : 'raw', company, grade, warn;
    const g = get(r, col.grade), co = get(r, col.company).toUpperCase();
    const m = g.match(/^(psa|ace|bgs|beckett|cgc|tag|sgc)\s*[-:]?\s*(\d+(?:\.\d+)?)/i);
    if (sealed) { /* sealed products have no grade or condition */ }
    else if (m) { kind = 'graded'; company = m[1].toUpperCase() === 'BECKETT' ? 'BGS' : m[1].toUpperCase(); grade = m[2]; }
    else if (GRADERS.includes(co) && /^\d+(\.\d+)?$/.test(g)) { kind = 'graded'; company = co; grade = g; }
    else if (g && !/^(ungraded|raw|none|n\/a|-)$/i.test(g)) warn = 'grade "' + g + '" not recognised, added as a raw card';
    const cc = kind === 'raw' ? conditionCode(get(r, col.cond)) : { code: undefined };
    if (cc.warn) warn = cc.warn;
    const paidN = money(get(r, col.paid)), mktN = money(get(r, col.market));
    if (paidN === null || Number.isNaN(paidN)) noPaid++;
    if (mktN === null || Number.isNaN(mktN)) noPrice++;
    const card = {
      name, set: get(r, col.set) || 'Unknown set', number: get(r, col.num) || '-', kind, condition: cc.code, company, grade, qty,
      paid: Math.round((paidN > 0 ? paidN : 0) * rate * 100) / 100, market: Math.round((mktN > 0 ? mktN : 0) * rate * 100) / 100, paidDaysAgo: 0
    };
    if (/\(JP\)\s*$|japanese|\(JP\)/i.test(name + ' ' + card.set)) card.lang = 'ja';
    card.game = gm.game; if (gm.gameName) card.gameName = gm.gameName;
    const v = get(r, col.variant); if (v && !/^normal$/i.test(v)) card.variant = v;
    out.cards.push(card);
    if (warn) out.notes.push('Line ' + line + ' (' + name + '): ' + warn + '.');
  });
  if (noPaid && out.cards.length) out.notes.push(noPaid + (noPaid === 1 ? ' card has' : ' cards have') + ' no purchase price, so they show £0 paid. Edit them later if you know it.');
  if (noPrice && out.cards.length) out.notes.push(noPrice + (noPrice === 1 ? ' card has' : ' cards have') + ' no price in the file. Raw cards will get a live price once matched; graded cards will show £0 until you enter one.');
  return out;
}

export function importDialog(onDone) {
  let parsed = null, fileName = '';
  const body = el('div', { style: 'display:grid;gap:14px;min-width:min(560px,80vw)' });
  const input = el('input', { type: 'file', accept: '.csv,text/csv,text/plain', class: 'sr', id: 'imp-file', 'aria-label': 'Choose a CSV file' });
  const pick = el('label', { class: 'btn primary', for: 'imp-file', text: 'Choose a CSV file' });
  const cur = el('select', { id: 'imp-cur', 'aria-label': 'Currency of prices in the file' },
    [['GBP', '£ Pounds'], ['USD', '$ US dollars'], ['EUR', '€ Euros']].map(([v, t]) => el('option', { value: v, text: t })));
  const msg = el('p', { class: 'small', role: 'status' });
  const preview = el('div');
  const go = el('button', { type: 'button', class: 'primary', id: 'imp-go', text: 'Import', disabled: true });
  const dropSample = el('input', { type: 'checkbox', id: 'imp-sample', checked: true });
  const sampleRow = hasSample() ? el('label', { class: 'small', style: 'display:flex;gap:8px;align-items:center' }, dropSample, 'Remove the sample cards when importing') : null;

  body.append(
    el('p', { class: 'muted small', text: 'In Collectr, open your portfolio, then Export, and save the CSV. Choose that file here. Nothing leaves your device.' }),
    el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;align-items:center' }, input, pick,
      el('label', { class: 'small', for: 'imp-cur', text: 'Prices in the file are in' }), cur),
    msg, preview, sampleRow,
    el('div', { class: 'dlg-actions' }, go));

  const d = openDialog('Import cards', body);
  let current = null;
  async function build() {
    preview.textContent = ''; go.disabled = true; current = null;
    if (!parsed) return;
    msg.textContent = ''; msg.style.color = '';
    let rate = 1;
    if (cur.value !== 'GBP') {
      try { rate = await fxRate(cur.value.toLowerCase()); }
      catch (e) { msg.style.color = 'var(--fail)'; msg.textContent = 'Could not get the exchange rate. Choose pounds, or try again later.'; return; }
    }
    const res = mapRows(parsed, rate);
    current = res;
    const total = res.cards.reduce((a, c) => a + c.qty, 0);
    msg.textContent = res.cards.length
      ? fileName + ': ' + res.cards.length + ' rows ready (' + total + ' cards)' + (res.skipped.length ? ', ' + res.skipped.length + ' skipped.' : '.')
      : fileName + ': nothing to import.';
    if (!res.cards.length) msg.style.color = 'var(--fail)';
    if (res.cards.length) {
      const rows = res.cards.slice(0, 6).map((c) => el('tr', null,
        el('td', { text: c.name }), el('td', { text: c.set }), el('td', { text: c.kind === 'sealed' ? 'Sealed' : c.kind === 'graded' ? c.company + ' ' + c.grade : conditionName(c.condition) }),
        el('td', { text: String(c.qty) }), el('td', { text: gbp(c.paid) })));
      preview.append(el('div', { class: 'table-wrap' }, el('table', null,
        el('thead', null, el('tr', null, ['Card', 'Set', 'Type', 'Qty', 'Paid each'].map((h) => el('th', { scope: 'col', text: h })))),
        el('tbody', null, rows))),
        el('p', { class: 'muted small', text: res.cards.length > 6 ? '…and ' + (res.cards.length - 6) + ' more.' : '' }));
    }
    const notes = res.notes.concat(res.skipped.slice(0, 20).map((s) => 'Skipped line ' + s.line + ' (' + s.name + '): ' + s.reason + '.'));
    if (res.skipped.length > 20) notes.push('…and ' + (res.skipped.length - 20) + ' more skipped rows.');
    if (notes.length) preview.append(el('details', null, el('summary', { text: notes.length + ' notes' }), el('ul', { class: 'small' }, notes.map((n) => el('li', { text: n })))));
    go.disabled = !res.cards.length;
    go.textContent = 'Import ' + res.cards.length + (res.cards.length === 1 ? ' row' : ' rows');
  }
  input.addEventListener('change', async () => {
    const f = input.files && input.files[0];
    if (!f) return;
    fileName = f.name;
    try { parsed = parseCsv(await f.text()); } catch (e) { parsed = null; msg.textContent = 'That file could not be read.'; return; }
    build();
  });
  cur.addEventListener('change', build);
  go.addEventListener('click', () => {
    if (!current || !current.cards.length) return;
    if (sampleRow && dropSample.checked) removeSample();
    current.cards.forEach((c) => addHolding(Object.assign({}, c, { imported: true })));
    d.close();
    if (onDone) onDone(current.cards.length);
  });
}
