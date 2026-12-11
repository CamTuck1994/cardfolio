import { el, kana, gbp, gbp0, deltaEl, variantLabel, shortDate } from '../ui.js';
import { getHoldings, hasSample, removeSample, getVisit, setVisit, getWishlist } from '../store.js';
import { snapshot, rollVisit, changesSince } from '../changes.js';
import { wishlistStatus } from '../wishlist.js';
import { ownedSets } from './sets.js';
import { loadLogos, setLogo } from '../setlogos.js';
import { portfolioSeries, priceSeries, priceNow, DAYS } from '../prices.js';
import { refreshPrices } from '../livePrices.js';
import { mountChart } from '../charts.js';
import { artContent } from '../images.js';
import { fillImages } from '../autoimage.js';
import { layerize } from '../layers.js';

const RANGES = [
  { id: '1M', days: 30, name: 'month' },
  { id: '3M', days: 90, name: '3 months' },
  { id: '6M', days: 180, name: '6 months' },
  { id: '1Y', days: 365, name: 'year' }
];

export default function dashboard(root) {
  let range = '1Y';
  let asTable = false;
  let chart = null;
  let lay = null;
  const wrap = el('div');
  root.append(wrap);

  // "Since your last visit" and wishlist price alerts, shown above the portfolio.
  function notices(holdings) {
    const box = el('div', { class: 'stack' });
    const snap = snapshot(holdings, priceNow, Date.now());
    const visit = rollVisit(getVisit(), snap);
    if (JSON.stringify(visit) !== JSON.stringify(getVisit())) setVisit(visit);
    const ch = changesSince(visit.base, snap, holdings);
    if (ch && (ch.rows.length || ch.added)) {
      const days = Math.max(1, Math.round((Date.now() - ch.since) / 86400000));
      box.append(el('section', { class: 'panel changes', 'aria-labelledby': 'chg-h' },
        el('h2', { id: 'chg-h', text: 'Since your last visit' }),
        el('p', { class: 'muted small', text: days + (days === 1 ? ' day' : ' days') + ' ago' }),
        el('p', null, 'Your portfolio is ', deltaEl(ch.total, ch.frac, true), ch.added ? ' (and ' + ch.added + ' new ' + (ch.added === 1 ? 'card' : 'cards') + ' added since).' : '.'),
        ch.rows.length ? el('ul', null, ch.rows.slice(0, 3).map((r) => el('li', null, el('span', { text: r.h.name }), deltaEl(r.change, r.from ? r.change / r.from : 0, true)))) : null));
    }
    if (getWishlist().length) wishlistStatus().then((rows) => {
      const hit = rows.filter((r) => r.reached);
      if (hit.length && box.isConnected) box.append(el('section', { class: 'panel alert-hit', role: 'status' }, el('h2', { text: 'Wishlist alert' }), el('p', null, hit.map((r) => r.w.name + ' is ' + gbp(r.price) + ' (your target ' + gbp(r.w.target) + ')').join('. ') + '. ', el('a', { href: '#/wishlist', text: 'Open your wishlist' }))));
    });
    return box;
  }

  // The six most valuable holdings, as big pictures.
  function topCards(holdings) {
    const best = holdings.map((h) => ({ h, v: h.qty * priceSeries(h)[0] })).sort((a, b) => b.v - a.v).slice(0, 6);
    return el('section', { class: 'panel', 'aria-labelledby': 'top-h' },
      el('div', { class: 'chart-head' }, el('h2', { id: 'top-h', text: 'Your most valuable cards' }), el('a', { href: '#/portfolio', class: 'quiet', text: 'See all' })),
      el('ul', { class: 'topcards' }, best.map(({ h, v }) => el('li', { 'data-top': h.name },
        el('span', { class: 'art' }, artContent(h)),
        el('span', { class: 'nm', text: h.name }),
        el('span', { class: 'v', text: gbp(v) }),
        h.qty > 1 ? el('span', { class: 'muted small', text: h.qty + ' copies' }) : null))));
  }
  // The three sets you are closest to finishing. Needs the card database, so it fills in a moment after the page appears.
  function setProgress() {
    const host = el('section', { class: 'panel', 'aria-labelledby': 'sp-h', hidden: true },
      el('div', { class: 'chart-head' }, el('h2', { id: 'sp-h', text: 'Closest to complete' }), el('a', { href: '#/sets', class: 'quiet', text: 'All sets' })));
    ownedSets().then(async (rows) => {
      rows = rows.filter((r) => r.have < r.total).sort((a, b) => b.have / b.total - a.have / a.total).slice(0, 3);
      if (!rows.length) return;
      const logos = await loadLogos();
      host.append(el('div', { class: 'stack' }, rows.map((r) => {
        const pc = Math.round((r.have / r.total) * 100);
        return el('a', { class: 'dset', href: '#/sets?slug=' + r.slug + '&g=' + r.gi, 'data-dset': r.name },
          setLogo(r.slug, r.name, logos), el('span', { class: 'dsetname' }, el('strong', { text: r.name }), el('span', { class: 'muted small', text: r.have + ' of ' + r.total + ' cards (' + pc + '%)' })),
          el('span', { class: 'progress', role: 'img', 'aria-label': pc + ' percent complete' }, el('i', { style: 'width:' + pc + '%' })));
      })));
      host.hidden = false;
    }).catch(() => { /* no card database yet: leave the panel out */ });
    return host;
  }

  function render() {
    if (chart) { chart.destroy(); chart = null; }
    if (lay) { lay.destroy(); lay = null; }
    wrap.textContent = '';
    const holdings = getHoldings();

    wrap.append(el('div', { class: 'page-head' },
      el('div', null, el('h1', null, 'Dashboard', kana('ダッシュボード')),
        el('p', { class: 'sub', text: 'Everything you hold, valued at today’s prices.' }))));

    if (hasSample()) {
      wrap.append(el('div', { class: 'banner' },
        el('span', { text: 'You are looking at sample cards with made-up prices. Add your own in Portfolio.' }),
        el('button', { type: 'button', text: 'Remove sample cards', onclick: () => { removeSample(); render(); } })));
    }

    if (!holdings.length) {
      wrap.append(el('div', { class: 'empty' },
        el('strong', { text: 'No cards yet' }),
        el('span', { text: 'Add a card in Portfolio to see its value and a chart of your collection here.' }),
        el('a', { class: 'btn primary', href: '#/portfolio', text: 'Go to Portfolio' })));
      return;
    }

    const full = portfolioSeries(holdings, DAYS);
    const now = full[full.length - 1];
    const gain = now.value - now.cost;
    const qty = holdings.reduce((a, h) => a + h.qty, 0);

    let rawV = 0, gradedV = 0, rawN = 0, gradedN = 0, sealV = 0, sealN = 0;
    holdings.forEach((h) => {
      const v = h.qty * priceSeries(h)[0];
      if (h.kind === 'sealed') { sealV += v; sealN += h.qty; } else if (h.kind === 'graded') { gradedV += v; gradedN += h.qty; } else { rawV += v; rawN += h.qty; }
    });

    const g1 = [
      el('section', { class: 'hero', 'aria-label': 'Portfolio value' },
        el('span', { class: 'lbl', text: 'Market value' }),
        el('p', { class: 'hero-figure', text: gbp(now.value) }),
        el('span', null, deltaEl(gain, now.cost ? gain / now.cost : null), el('span', { class: 'muted', text: ' compared with what you paid' }))),
      el('div', { class: 'stat-tiles' },
        stat('Amount paid', gbp(now.cost)),
        stat('Cards held', String(qty), holdings.length + ' different cards'),
        stat('Sets collected', String(new Set(holdings.map((h) => h.set).filter(Boolean)).size), 'across ' + new Set(holdings.map((h) => h.game || 'pokemon')).size + (new Set(holdings.map((h) => h.game || 'pokemon')).size === 1 ? ' game' : ' games')),
        stat('Graded share', gradedV + rawV ? Math.round((gradedV / (gradedV + rawV)) * 100) + '%' : '0%', gradedN + ' graded, ' + rawN + ' raw' + (sealN ? ', ' + sealN + ' sealed' : '')))];

    // range filter: one row above everything it scopes
    const rangeSeg = el('div', { class: 'seg', role: 'group', 'aria-label': 'Time range' },
      RANGES.map((r) => el('button', {
        type: 'button', 'aria-pressed': String(r.id === range), text: r.id,
        onclick: () => { range = r.id; render(); }
      })));
    const rangebar = el('div', { class: 'rangebar' }, el('span', { class: 'lbl', text: 'Show the last' }), rangeSeg);

    const def = RANGES.find((r) => r.id === range);
    const rows = full.slice(full.length - 1 - def.days);

    // chart card
    const chartHost = el('div');
    const chartCard = el('section', { class: 'panel', 'aria-labelledby': 'chart-h' },
      el('div', { class: 'chart-head' },
        el('div', null, el('h2', { id: 'chart-h', text: 'Portfolio value over time' }),
          el('p', { text: 'Prices in pounds. Selling fees and postage are not deducted.' })),
        el('button', {
          type: 'button', class: 'quiet', 'aria-pressed': String(asTable), text: asTable ? 'Show chart' : 'Show as table',
          onclick: () => { asTable = !asTable; render(); }
        })),
      asTable ? tableView(rows) : chartHost,
      asTable ? null : el('div', { class: 'legend' },
        el('span', null, el('span', { class: 'k', style: 'border-color:var(--series-1)' }), 'Market value'),
        el('span', null, el('span', { class: 'k', style: 'border-color:var(--context)' }), 'Amount paid')));

    // side column
    const total = rawV + gradedV + sealV;
    const share = (v) => (total ? (v / total) * 100 : 0);
    const rawShare = share(rawV), gradedShare = share(gradedV), sealShare = share(sealV);
    const alloc = el('section', { class: 'panel', 'aria-labelledby': 'alloc-h' },
      el('h2', { id: 'alloc-h', text: sealN ? 'Raw, graded and sealed' : 'Raw and graded' }),
      el('div', { class: 'segbar', role: 'img', 'aria-label': 'Raw ' + Math.round(rawShare) + ' percent, graded ' + Math.round(gradedShare) + ' percent' + (sealN ? ', sealed ' + Math.round(sealShare) + ' percent' : '') },
        rawV > 0 ? el('span', { style: 'flex:' + rawV + ';background:var(--series-1)' }) : null,
        gradedV > 0 ? el('span', { style: 'flex:' + gradedV + ';background:var(--series-2)' }) : null,
        sealV > 0 ? el('span', { style: 'flex:' + sealV + ';background:var(--context)' }) : null),
      el('div', { class: 'alloc' },
        allocRow('var(--series-1)', 'Raw cards', rawN, rawV, rawShare),
        allocRow('var(--series-2)', 'Graded cards', gradedN, gradedV, gradedShare),
        sealN ? allocRow('var(--context)', 'Sealed products', sealN, sealV, sealShare) : null));

    const movers = holdings.map((h) => {
      const sr = priceSeries(h);
      const start = Math.min(def.days, h.paidDaysAgo);
      const p0 = sr[start], p1 = sr[0];
      return { h, change: (p1 - p0) * h.qty, frac: p0 ? p1 / p0 - 1 : 0 };
    }).sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, 5);

    const moversCard = el('section', { class: 'panel', 'aria-labelledby': 'mv-h' },
      el('h2', { id: 'mv-h', text: 'Biggest moves in the last ' + def.name }),
      el('ul', { class: 'movers' }, movers.map((m) => el('li', null,
        el('span', { class: 'thumb' }, artContent(m.h)),
        el('span', { style: 'min-width:0' }, el('span', { class: 'nm', text: m.h.name }), el('span', { class: 'vr', text: variantLabel(m.h) })),
        deltaEl(m.change, m.frac, true)))));

    lay = layerize([
      { label: 'Portfolio value', nodes: g1 },
      { label: 'Your best cards', nodes: [topCards(holdings), setProgress()] },
      { label: 'Value over time', nodes: [rangebar, chartCard] },
      { label: 'Breakdown', nodes: [el('div', { class: 'dash-grid2' }, alloc, moversCard)] }
    ]);
    wrap.append(notices(holdings), lay.el);

    if (!asTable) {
      chart = mountChart(chartHost, {
        rows,
        label: 'Line chart of portfolio market value against amount paid, last ' + def.name + '. Use the arrow keys to read each day.',
        keys: [
          { key: 'cost', name: 'Amount paid', color: 'var(--context)', step: true },
          { key: 'value', name: 'Market value', color: 'var(--series-1)', area: true }
        ]
      });
    }
  }

  function stat(label, value, sub) {
    return el('div', { class: 'stat' }, el('span', { class: 'lbl', text: label }), el('span', { class: 'val', text: value }),
      sub ? el('span', { class: 'lbl', text: sub }) : null);
  }
  function allocRow(color, label, count, value, share) {
    return el('div', { class: 'row' },
      el('span', { style: 'display:flex;align-items:center;gap:8px' }, el('span', { class: 'sw', style: 'background:' + color }),
        el('span', null, label, el('span', { class: 'sub', text: count + (count === 1 ? ' card' : ' cards') }))),
      el('span', { style: 'text-align:right' }, el('strong', { text: gbp0(value) }), el('span', { class: 'sub', text: Math.round(share) + '%' })));
  }
  function tableView(rows) {
    const step = Math.max(1, Math.round(rows.length / 12));
    const picks = rows.filter((r, i) => i % step === 0 || i === rows.length - 1);
    return el('div', { class: 'tablewrap' }, el('table', null,
      el('thead', null, el('tr', null, el('th', { text: 'Date' }), el('th', { class: 'num', text: 'Market value' }),
        el('th', { class: 'num', text: 'Amount paid' }), el('th', { class: 'num', text: 'Gain' }))),
      el('tbody', null, picks.map((r) => el('tr', null,
        el('td', { text: shortDate(r.t) }), el('td', { class: 'num', text: gbp(r.value) }),
        el('td', { class: 'num', text: gbp(r.cost) }), el('td', { class: 'num', text: gbp(r.value - r.cost) }))))));
  }

  render();
  const again = () => { if (wrap.isConnected) render(); };
  Promise.resolve(fillImages(again)).then(() => refreshPrices(again));
  return () => { if (chart) chart.destroy(); if (lay) lay.destroy(); };
}
