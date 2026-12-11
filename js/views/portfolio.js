import { importDialog } from '../importer.js';
import { el, kana, gbp, deltaEl, variantLabel, conditionName, CONDITION_ORDER, COMPANIES, openDialog, GAMES, gameId, gameLabel } from '../ui.js';
import { getHoldings, getHolding, addHolding, removeHolding, hasSample, removeSample, updateHolding } from '../store.js';
import { priceSeries, DAYS, usesLive, conditionFactor } from '../prices.js';
import { refreshPrices } from '../livePrices.js';
import { mountChart } from '../charts.js';
import { artContent } from '../images.js';
import { fillImages, cleanName } from '../autoimage.js';
import { searchCatalog, tcgpUrls } from '../catalog.js';
import { gradeDecision } from '../gradecalc.js';
import { photoUrl, setPhoto, removePhoto } from '../photos.js';
import { searchCards, getCard } from '../cards.js';

export default function portfolio(root) {
  let kind = 'all';
  let sort = 'value';
  let game = 'all';
  const wrap = el('div');
  root.append(wrap);

  const unit = (h) => priceSeries(h)[0];
  const value = (h) => h.qty * unit(h);
  const cost = (h) => h.qty * h.paid;
  const gain = (h) => value(h) - cost(h);

  function sorter(a, b) {
    if (sort === 'name') return a.name.localeCompare(b.name);
    if (sort === 'gain') return gain(b) - gain(a);
    return value(b) - value(a);
  }

  const refreshAfter = () => { render(); const again = () => { if (wrap.isConnected) render(); }; Promise.resolve(fillImages(again)).then(() => refreshPrices(again)); };

  function render() {
    wrap.textContent = '';
    const all = getHoldings();
    wrap.append(el('div', { class: 'page-head' },
      el('div', null, el('h1', null, 'Portfolio', kana('ポートフォリオ')),
        el('p', { class: 'sub', text: 'Raw cards are grouped by condition and graded cards by grader and grade, so each price sits next to its own kind.' })),
      el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' },
        el('button', { type: 'button', text: 'Import', onclick: () => importDialog(refreshAfter) }),
        el('button', { type: 'button', class: 'primary', text: 'Add a card', onclick: () => addDialog() }))));

    if (hasSample()) {
      wrap.append(el('div', { class: 'banner' },
        el('span', { text: 'Sample cards with made-up prices are shown.' }),
        el('button', { type: 'button', text: 'Remove sample cards', onclick: () => { removeSample(); render(); } })));
    }

    const gamesPresent = [...new Map(all.map((h) => [gameId(h), gameLabel(h)])).entries()];
    if (game !== 'all' && !gamesPresent.some(([id]) => id === game)) game = 'all';
    wrap.append(el('div', { class: 'toolbar' },
      el('div', { class: 'seg', role: 'group', 'aria-label': 'Card type' },
        [['all', 'All'], ['raw', 'Raw'], ['graded', 'Graded'], ['sealed', 'Sealed']].filter(([id]) => id !== 'sealed' || all.some((h) => h.kind === 'sealed') || kind === 'sealed').map(([id, label]) =>
          el('button', { type: 'button', 'aria-pressed': String(kind === id), text: label, onclick: () => { kind = id; render(); } }))),
      el('span', { class: 'grow' }),
      gamesPresent.length > 1 ? el('label', { class: 'sr', for: 'game', text: 'Show game' }) : null,
      gamesPresent.length > 1 ? el('select', { id: 'game', onchange: (e) => { game = e.target.value; render(); } },
        [el('option', { value: 'all', selected: game === 'all', text: 'All games' })].concat(gamesPresent.map(([id, label]) => el('option', { value: id, selected: game === id, text: label })))) : null,
      el('label', { class: 'sr', for: 'sort', text: 'Sort cards by' }),
      el('select', { id: 'sort', onchange: (e) => { sort = e.target.value; render(); } },
        [['value', 'Highest value'], ['gain', 'Biggest gain'], ['name', 'Name']].map(([v, t]) =>
          el('option', { value: v, selected: sort === v, text: t })))));

    const list = all.filter((h) => (kind === 'all' || h.kind === kind) && (game === 'all' || gameId(h) === game));
    if (!list.length) {
      wrap.append(el('div', { class: 'empty' },
        el('strong', { text: all.length ? 'Nothing in this view' : 'No cards yet' }),
        el('span', { text: all.length ? 'Try another card type above.' : 'Add your first card to start tracking its value.' }),
        all.length ? null : el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;justify-content:center' }, el('button', { type: 'button', text: 'Import from a CSV', onclick: () => importDialog(refreshAfter) }), el('button', { type: 'button', class: 'primary', text: 'Add a card', onclick: () => addDialog() }))));
      return;
    }

    // All: two sections. Raw only: one section per condition. Graded only: one section per grader.
    const raw = list.filter((h) => h.kind === 'raw');
    const graded = list.filter((h) => h.kind === 'graded');
    const sealed = list.filter((h) => h.kind === 'sealed');
    const groups = [];
    if (kind === 'all') {
      if (raw.length) groups.push({ title: 'Raw cards', items: raw.slice().sort(sorter) });
      if (graded.length) groups.push({ title: 'Graded cards', items: graded.slice().sort(sorter) });
      if (sealed.length) groups.push({ title: 'Sealed products', items: sealed.slice().sort(sorter) });
    } else if (kind === 'sealed') {
      groups.push({ title: 'Sealed products', items: sealed.slice().sort(sorter) });
    } else if (kind === 'raw') {
      CONDITION_ORDER.forEach((c) => {
        const g = raw.filter((h) => h.condition === c).sort(sorter);
        if (g.length) groups.push({ title: 'Raw, ' + conditionName(c).toLowerCase(), items: g });
      });
    } else {
      COMPANIES.forEach((co) => {
        const g = graded.filter((h) => h.company === co).sort(sorter);
        if (g.length) groups.push({ title: co + ' graded', items: g });
      });
    }

    groups.forEach((g) => {
      const total = g.items.reduce((a, h) => a + value(h), 0);
      const n = g.items.reduce((a, h) => a + h.qty, 0);
      const grid = el('div', { class: 'cardgrid' }, g.items.map(tile));
      grid.addEventListener('pointermove', (e) => {
        const art = e.target.closest && e.target.closest('.ctile') && e.target.closest('.ctile').querySelector('.art');
        if (!art) return;
        const r = art.getBoundingClientRect();
        art.style.setProperty('--mx', ((e.clientX - r.left) / r.width) * 100 + '%');
        art.style.setProperty('--my', ((e.clientY - r.top) / r.height) * 100 + '%');
      });
      wrap.append(el('section', { class: 'group' },
        el('div', { class: 'group-head' }, el('h2', { text: g.title }),
          el('span', { class: 'tot', text: n + (n === 1 ? ' card, ' : ' cards, ') + gbp(total) })),
        grid));
    });
  }

  function tile(h) {
    const g = gain(h);
    return el('button', { type: 'button', class: 'ctile', 'aria-label': h.name + ', ' + variantLabel(h) + ', ' + gbp(value(h)) + '. Open details.', onclick: () => detail(h.id) },
      el('div', { class: 'art' }, artContent(h)),
      el('div', { class: 'tmeta' }, el('span', { class: 'tname', text: h.name }), el('span', { class: 'tset', text: h.set }), el('span', { class: 'tset', text: (gameId(h) === 'pokemon' ? '' : gameLabel(h) + ' · ') + '#' + h.number })),
      el('div', { class: 'tprice' }, el('span', { class: 'v', text: gbp(value(h)) }), h.qty > 1 ? el('span', { class: 'muted small', text: gbp(unit(h)) + ' each' }) : null),
      el('div', { class: 'tfoot' }, el('span', { class: 'pill ' + h.kind, text: variantLabel(h) }), deltaEl(g, cost(h) ? g / cost(h) : null)));
  }

  function detail(id) {
    const h = getHolding(id);
    if (!h) return;
    const g = gain(h);
    const host = el('div');
    let chart = null;
    let sure = false;
    const removeBtn = el('button', { type: 'button', class: 'danger', text: 'Remove card' });
    const artBox = el('div', { class: 'art' });
    const scanMsg = el('p', { class: 'err', role: 'alert' });
    const scanInput = el('input', { type: 'file', accept: 'image/*', class: 'sr', id: 'scan-file', 'aria-label': 'Choose a photo of this card' });
    const scanBtn = el('label', { class: 'btn', for: 'scan-file' });
    const scanDel = el('button', { type: 'button', class: 'quiet', text: 'Remove my scan' });
    const scanRow = el('div', { class: 'scanrow' }, scanInput, scanBtn, scanDel);
    const drawArt = () => {
      artBox.replaceChildren(artContent(h, 'high'));
      const mine = !!photoUrl(h.id);
      scanBtn.textContent = mine ? 'Replace my scan' : 'Add my scan';
      scanDel.hidden = !mine;
    };
    scanInput.addEventListener('change', async () => {
      scanMsg.textContent = '';
      const f = scanInput.files && scanInput.files[0];
      if (!f) return;
      try { await setPhoto(h.id, f); drawArt(); render(); } catch (e) { scanMsg.textContent = e.message; }
      scanInput.value = '';
    });
    scanDel.addEventListener('click', async () => { await removePhoto(h.id); drawArt(); render(); });
    drawArt();
    const body = el('div', { class: 'stack' },
      el('div', { class: 'dlg-body' },
        el('div', { class: 'stack' }, artBox, scanRow, scanMsg),
        el('div', { class: 'stack' },
          el('div', null, el('strong', { text: h.name }), el('span', { class: 'sub', text: h.set + ', #' + h.number })),
          el('span', { class: 'pill ' + h.kind, style: 'justify-self:start', text: variantLabel(h) }),
          el('div', { class: 'facts' },
            fact('Quantity', String(h.qty)), fact('Paid each', gbp(h.paid)), fact('Market each', gbp(unit(h))),
            fact('Value', gbp(value(h))), el('div', null, el('span', { class: 'l', text: 'Gain or loss' }), deltaEl(g, cost(h) ? g / cost(h) : null))))),
      liveNote(h, () => { d.close(); render(); detail(h.id); }),
      h.sample || h.kind !== 'raw' ? null : gradePanel(h, unit(h)),
      h.sample ? null : fixPicker(h, () => { d.close(); refreshAfter(); detail(h.id); }),
      el('div', null, el('h3', { text: 'Price over the last year' }),
        h.sample ? null : el('p', { class: 'muted small', text: usesLive(h) ? 'History is built from the prices this app has recorded since you added the card, so it grows over time.' : 'This card holds at the price you entered.' }),
        host),
      el('div', { class: 'dlg-actions' }, removeBtn));
    const d = openDialog(h.name, body, () => { if (chart) chart.destroy(); });
    removeBtn.addEventListener('click', () => {
      if (!sure) { sure = true; removeBtn.textContent = 'Click again to remove'; return; }
      removeHolding(h.id); d.close(); render();
    });
    const sr = priceSeries(h);
    const today = new Date(); today.setHours(12, 0, 0, 0);
    const rows = [];
    for (let i = DAYS; i >= 0; i--) rows.push({ t: new Date(today.getTime() - i * 86400000), price: sr[i] });
    chart = mountChart(host, { rows, height: 200, label: 'Line chart of the price of ' + h.name + ' over the last year', keys: [{ key: 'price', name: 'Price', color: 'var(--series-1)', area: true }] });
  }
  // "Grade or don't": the prices of graded copies have no free source, so you enter them, and the sums are done for you.
  function gradePanel(h, rawNow) {
    const saved = h.gradeCalc || {};
    const input = (id, label, val, step) => el('div', null, el('label', { class: 'field', for: id, text: label }), el('input', { id, type: 'number', min: '0', step: step || '0.01', value: val == null ? '' : String(val), inputmode: 'decimal' }));
    const OUT = [['g10', 'Grade 10', 30], ['g9', 'Grade 9', 50], ['g8', 'Grade 8', 15], ['g7', 'Grade 7 or lower', 5]];
    const fee = input('gc-cost', 'Cost to grade (fee, postage, insurance), £', saved.cost);
    const cells = OUT.flatMap(([k, label, dp]) => [input('gc-p-' + k, label + ': your chance, %', saved['p' + k] != null ? saved['p' + k] : dp, '1'), input('gc-v-' + k, label + ': sells for, £', saved['v' + k])]);
    const out = el('div', { class: 'gc-out', 'aria-live': 'polite' });
    const box = el('details', { class: 'gc' }, el('summary', { text: 'Grade or don\'t?' }),
      el('p', { class: 'muted small', text: 'Works out whether grading this card should pay off. Graded prices have no free source, so look up recent sales of graded copies and type them in. The chances are your own guess, so be honest about the card\'s condition. Check your grader\'s current fees.' }),
      el('div', { class: 'gc-grid' }, fee, ...cells), out);
    const calc = () => {
      const g = (id) => { const v = box.querySelector('#' + id).value; return v === '' ? null : Number(v); };
      const state = { cost: g('gc-cost') }; OUT.forEach(([k]) => { state['p' + k] = g('gc-p-' + k); state['v' + k] = g('gc-v-' + k); });
      updateHolding(h.id, { gradeCalc: state });
      const empty = state.cost == null || OUT.some(([k]) => state['v' + k] == null);
      if (empty) { out.replaceChildren(el('p', { class: 'muted small', text: 'Enter the cost and what each grade sells for to see the result.' })); return; }
      const r = gradeDecision({ raw: rawNow, cost: state.cost, outcomes: OUT.map(([k, label]) => ({ label, p: state['p' + k] || 0, price: state['v' + k] })) });
      if (!r.ok) { out.replaceChildren(el('p', { class: 'err', text: r.reason })); return; }
      out.replaceChildren(
        el('p', { class: 'gc-verdict ' + (r.net > 0 ? 'yes' : 'no') }, r.net > 0 ? 'Worth grading' : 'Sell it raw', ' ', el('span', { class: 'muted', text: 'Expected result ' + (r.net >= 0 ? '+' : '-') + gbp(Math.abs(r.net)) + ' compared with selling it raw at ' + gbp(rawNow) + '.' })),
        el('ul', { class: 'gc-list' }, r.perGrade.map((x) => el('li', { text: x.label + ' (' + x.p + '%): ' + (x.profit >= 0 ? 'gain ' : 'lose ') + gbp(Math.abs(x.profit)) }))),
        r.breakEven != null ? el('p', { class: 'muted small', text: 'You break even if the chance of a ' + r.topLabel.toLowerCase() + ' is about ' + Math.round(r.breakEven) + '% (the rest ending at the lowest grade).' }) : el('p', { class: 'muted small', text: 'Even a ' + r.topLabel.toLowerCase() + ' would not cover the cost, so grading cannot pay off at these prices.' }));
    };
    box.addEventListener('input', calc); calc();
    return box;
  }
  // "Wrong card?": search the catalogue and pin the right card or product. The choice is remembered and never overwritten.
  function fixPicker(h, again) {
    const box = el('div', { class: 'stack', hidden: true });
    const input = el('input', { type: 'search', id: 'fix-q', 'aria-label': 'Search for the right card or product', autocomplete: 'off', value: cleanName(h.name) });
    const list = el('div', { class: 'stack', 'aria-live': 'polite' });
    const search = async () => {
      list.replaceChildren(el('p', { class: 'muted small', text: 'Searching…' }));
      let res = [];
      try { res = await searchCatalog(h, input.value); } catch (e) { /* offline */ }
      if (!res.length) { list.replaceChildren(el('p', { class: 'muted small', text: 'Nothing found. Try fewer words, such as just the name.' })); return; }
      list.replaceChildren(...res.map((r) => el('button', { type: 'button', class: 'pick', 'data-id': String(r.id), onclick: () => {
        updateHolding(h.id, { tcgp: r.id, tcgpSlug: r.slug, tcgpTried: true, img: undefined, dbId: undefined, imgTried: true, live: undefined, pinned: true, name: r.name.replace(/\s+-\s+[\w/-]*\d[\w/-]*$/, ''), set: r.group, number: r.num || h.number });
        again();
      } }, el('img', { src: tcgpUrls(r.id)[1], alt: '', width: 40, loading: 'lazy' }), el('span', null, el('strong', { text: r.name }), el('span', { class: 'sub', text: r.group + (r.num ? ', #' + r.num : '') })))));
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); search(); } });
    box.append(el('div', { style: 'display:flex;gap:8px' }, input, el('button', { type: 'button', class: 'btn', text: 'Search', onclick: search })), list);
    const open = el('button', { type: 'button', class: 'quiet', text: h.pinned ? 'Wrong card? Choose again' : 'Wrong card?', onclick: () => { box.hidden = !box.hidden; if (!box.hidden && !list.children.length) search(); } });
    return el('div', { class: 'stack' }, open, box);
  }
  function liveNote(h, again) {
    if (h.sample) return null;
    if (h.kind === 'graded') return el('p', { class: 'muted small', text: 'Graded cards use the price you entered. Live graded prices are not available from the free sources.' });
    if (h.kind !== 'raw' && h.kind !== 'sealed') return null;
    if (h.manual) return el('p', { class: 'muted small' }, 'Using your own price. ', el('button', { type: 'button', class: 'quiet', text: 'Use the live price', onclick: () => { updateHolding(h.id, { manual: false }); again(); } }));
    if (usesLive(h)) {
      const f = conditionFactor(h.condition);
      const when = new Date(h.live.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
      return el('p', { class: 'muted small' },
        'Live price: ' + gbp(h.live.gbp) + ' (' + h.live.src + ' ' + h.live.field + ', ' + h.live.orig.toFixed(2) + ' ' + h.live.cur + ', checked ' + when + ').' +
        (f !== 1 ? ' Adjusted to ' + Math.round(f * 100) + '% for this condition, which is an estimate. ' : ' '),
        el('button', { type: 'button', class: 'quiet', text: 'Use my own price', onclick: () => { updateHolding(h.id, { manual: true }); again(); } }));
    }
    if (h.dbId) return el('p', { class: 'muted small', text: h.live && h.live.none ? 'No live price is available for this card, so it uses the price you entered.' + (h.market ? '' : ' You left it blank, so it counts as £0. Add the card again with your own price.') : 'Looking up the live price…' });
    if (Number.isInteger(h.tcgp) && (h.kind === 'raw' || h.kind === 'sealed')) return el('p', { class: 'muted small', text: h.live && h.live.none ? 'No live price is available for this item, so it uses the price you entered.' : 'Looking up the live price…' });
    return el('p', { class: 'muted small', text: 'This card is not linked to the card database, so it uses the price you entered. Add it again through search to get live prices.' });
  }
  function fact(l, v) { return el('div', null, el('span', { class: 'l', text: l }), el('span', { class: 'v', text: v })); }

  function addDialog() {
    const f = {};
    const field = (label, node, wide) => el('div', { class: wide ? 'wide' : null }, el('label', { class: 'field', for: node.id, text: label }), node);
    f.name = el('input', { id: 'f-name', type: 'text', autocomplete: 'off' });
    f.set = el('input', { id: 'f-set', type: 'text', autocomplete: 'off' });
    f.number = el('input', { id: 'f-number', type: 'text', autocomplete: 'off', placeholder: 'e.g. 199/165' });
    f.kind = el('select', { id: 'f-kind' }, el('option', { value: 'raw', text: 'Raw card' }), el('option', { value: 'graded', text: 'Graded card' }), el('option', { value: 'sealed', text: 'Sealed product' }));
    f.game = el('select', { id: 'f-game' }, Object.entries(GAMES).map(([id, label]) => el('option', { value: id, text: label })));
    f.condition = el('select', { id: 'f-cond' }, CONDITION_ORDER.map((c) => el('option', { value: c, text: c + ', ' + conditionName(c).toLowerCase() })));
    f.company = el('select', { id: 'f-co' }, COMPANIES.map((c) => el('option', { value: c, text: c })));
    f.grade = el('input', { id: 'f-grade', type: 'text', value: '10', autocomplete: 'off' });
    f.qty = el('input', { id: 'f-qty', type: 'number', min: '1', step: '1', value: '1' });
    f.paid = el('input', { id: 'f-paid', type: 'number', min: '0', step: '0.01', placeholder: '0.00' });
    f.market = el('input', { id: 'f-market', type: 'number', min: '0', step: '0.01', placeholder: '0.00' });
    f.date = el('input', { id: 'f-date', type: 'date', max: new Date().toISOString().slice(0, 10) });
    const rawBox = field('Condition', f.condition);
    const gradedBox = el('div', { class: 'wide', style: 'display:grid;grid-template-columns:1fr 1fr;gap:12px', hidden: true },
      field('Grading company', f.company), field('Grade', f.grade));
    const err = el('p', { class: 'err', role: 'alert' });
    f.kind.addEventListener('change', () => {
      const g = f.kind.value === 'graded';
      rawBox.hidden = g || f.kind.value === 'sealed'; gradedBox.hidden = !g;
    });
    const searchBox = el('div', { class: 'wide' });
    f.game.addEventListener('change', () => { searchBox.hidden = f.game.value !== 'pokemon'; });
    // Card database search: picking a result fills the name, set, number and image.
    let picked = null, timer = null, ctl = null;
    const q = el('input', { id: 'f-search', type: 'text', autocomplete: 'off', placeholder: 'Type a card name, for example Charizard' });
    const status = el('p', { class: 'muted small', role: 'status', 'aria-live': 'polite' });
    const results = el('div', { class: 'results' });
    const chosen = el('div', { class: 'chosen', hidden: true });
    const showChosen = () => {
      chosen.hidden = !picked;
      if (!picked) return;
      chosen.replaceChildren(el('div', { class: 'art' }, artContent({ id: 'new', name: picked.name, img: picked.img })),
        el('span', null, el('strong', { text: picked.name }), el('span', { class: 'sub', text: (picked.set || '') + (picked.number ? ', #' + picked.number : '') })),
        el('button', { type: 'button', class: 'quiet', text: 'Clear', onclick: () => { picked = null; showChosen(); } }));
    };
    async function doSearch() {
      const term = q.value.trim();
      results.replaceChildren();
      if (term.length < 2) { status.textContent = ''; return; }
      if (ctl) ctl.abort();
      ctl = new AbortController();
      status.textContent = 'Searching…';
      try {
        const found = await searchCards(term, ctl.signal);
        status.textContent = found.length ? found.length + ' found. Choose your card.' : 'No cards found. Check the spelling, or fill in the details below.';
        results.replaceChildren(...found.map((c) => el('button', { type: 'button', class: 'result', 'aria-label': c.name + ', number ' + c.localId + ', ' + c.id,
          onclick: async () => {
            status.textContent = 'Loading ' + c.name + '…';
            try {
              const d = await getCard(c.id);
              picked = d; f.name.value = d.name || c.name; f.set.value = d.set; f.number.value = d.number;
              results.replaceChildren(); status.textContent = ''; showChosen(); f.paid.focus();
            } catch (e) { status.textContent = 'Could not load that card. You can still fill in the details below.'; }
          } },
          el('div', { class: 'art' }, artContent({ id: 'r' + c.id, name: c.name, img: c.img })),
          el('span', { class: 'rn', text: c.name }), el('span', { class: 'rs', text: '#' + c.localId + ' · ' + c.id }))));
      } catch (e) {
        if (e.name === 'AbortError') return;
        status.textContent = 'Could not reach the card database. Fill in the details below instead.';
      }
    }
    f.name.addEventListener('input', () => { if (picked && f.name.value.trim() !== picked.name) { picked = null; showChosen(); } });
    q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(doSearch, 350); });
    const form = el('form', { class: 'stack', novalidate: true },
      searchBox,
      el('div', { class: 'form' },
        field('Card name', f.name, true), field('Set', f.set), field('Card number', f.number),
        field('Game', f.game), field('Type', f.kind), rawBox, gradedBox,
        field('Quantity', f.qty), field('Paid for each (£)', f.paid),
        field('Market price now, each (£)', f.market), field('Date bought (optional)', f.date)),
      el('p', { class: 'muted small', text: 'For a raw card chosen from search, leave the market price blank to use the live price. Graded cards use the price you enter.' }),
      err,
      el('div', { class: 'dlg-actions' },
        el('button', { type: 'button', text: 'Cancel', onclick: () => d.close() }),
        el('button', { type: 'submit', class: 'primary', text: 'Add card' })));
    searchBox.append(el('label', { class: 'field', for: 'f-search', text: 'Find your Pokémon card' }), q, status, results, chosen);
    const d = openDialog('Add a card', form);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = f.name.value.trim();
      const qty = Math.floor(Number(f.qty.value));
      const paid = Number(f.paid.value), market = f.market.value === '' ? 0 : Number(f.market.value);
      if (!name) { err.textContent = 'Enter the card name.'; f.name.focus(); return; }
      if (!(qty >= 1)) { err.textContent = 'Quantity must be 1 or more.'; f.qty.focus(); return; }
      if (f.paid.value === '' || !(paid >= 0)) { err.textContent = 'Enter what you paid for each card, or 0.'; f.paid.focus(); return; }
      const graded = f.kind.value === 'graded';
      const liveOk = !!(picked && picked.id && f.kind.value === 'raw');
      if ((f.market.value === '' && !liveOk) || (f.market.value !== '' && !(market >= 0))) { err.textContent = liveOk ? 'The market price must be 0 or more, or leave it blank.' : 'Enter the current market price for each card.'; f.market.focus(); return; }
      if (graded && !f.grade.value.trim()) { err.textContent = 'Enter the grade, for example 10 or 9.5.'; f.grade.focus(); return; }
      let paidDaysAgo = 0;
      if (f.date.value) {
        const diff = Math.round((Date.now() - new Date(f.date.value).getTime()) / 86400000);
        paidDaysAgo = Math.max(0, Math.min(DAYS, diff));
      }
      addHolding({
        name, set: f.set.value.trim() || 'Unknown set', number: f.number.value.trim() || '-', kind: f.kind.value,
        game: f.game.value, condition: f.kind.value === 'raw' ? f.condition.value : undefined, company: graded ? f.company.value : undefined, grade: graded ? f.grade.value.trim() : undefined,
        qty, paid, market, paidDaysAgo,
        img: picked && picked.img ? picked.img : undefined, dbId: picked ? picked.id : undefined
      });
      d.close(); render();
      const again = () => { if (wrap.isConnected) render(); };
      Promise.resolve(fillImages(again)).then(() => refreshPrices(again));
    });
    f.name.focus();
  }

  render();
  const again = () => { if (wrap.isConnected) render(); };
  Promise.resolve(fillImages(again)).then(() => refreshPrices(again));
}
