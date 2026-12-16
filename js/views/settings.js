import { el, kana, gbp } from '../ui.js';
import { getHoldings, hasSample, removeSample, restoreSample, clearAll } from '../store.js';
import { source, priceSeries, getConditionFactors, setConditionFactors, CONDITION_DEFAULTS } from '../prices.js';
import { refreshPrices, getStatus } from '../livePrices.js';
import { conditionName, CONDITION_ORDER, gameLabel } from '../ui.js';
import { getTheme, setTheme } from '../theme.js';

// Installing the app. Chrome and Android offer a button; Safari on iPhone and iPad has to do it from the Share menu.
function installRow() {
  const standalone = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const btn = el('button', { type: 'button', id: 'install-btn', text: 'Install app', hidden: true, onclick: async () => { const e = window.__installPrompt; if (!e) return; e.prompt(); try { await e.userChoice; } catch (err) { /* ignore */ } window.__installPrompt = null; btn.hidden = true; } });
  const show = () => { btn.hidden = !window.__installPrompt; };
  show(); window.addEventListener('cardfolio-installable', show, { once: true });
  return el('div', { class: 'row', id: 'install-row' },
    el('div', null, el('strong', { text: 'Install on your device' }),
      el('p', { text: standalone ? 'Cardfolio is installed on this device. Your portfolio and last prices work offline; live prices and new pictures need a connection.' : 'Add Cardfolio to your home screen so it opens like an app and works offline with your last prices. On iPhone or iPad, open this page in Safari, tap the Share button, then Add to Home Screen. On Android or desktop Chrome, use the button when it appears, or the browser menu.' })),
    btn);
}

export default function settings(root) {
  const wrap = el('div');
  root.append(wrap);

  function render() {
    wrap.textContent = '';
    const theme = getTheme();
    let sureClear = false;
    const clearBtn = el('button', { type: 'button', class: 'danger', text: 'Delete all cards' });
    clearBtn.addEventListener('click', () => {
      if (!sureClear) { sureClear = true; clearBtn.textContent = 'Click again to delete everything'; return; }
      clearAll(); render();
    });

    wrap.append(
      el('div', { class: 'page-head' }, el('div', null, el('h1', null, 'Settings', kana('設定')))),
      el('section', { class: 'panel' }, el('div', { class: 'rows' },
        el('div', { class: 'row' },
          el('div', null, el('strong', { text: 'Theme' }), el('p', { text: 'Follow your device, or pick light or dark.' })),
          el('div', { class: 'seg', role: 'group', 'aria-label': 'Theme' },
            [['system', 'Device'], ['light', 'Light'], ['dark', 'Dark']].map(([id, label]) =>
              el('button', { type: 'button', 'aria-pressed': String(theme === id), text: label, onclick: () => { setTheme(id); render(); } })))),
        el('div', { class: 'row' },
          el('div', null, el('strong', { text: 'Price source' }), el('p', { text: source.note }),
            el('p', { text: 'These are market guide prices from Cardmarket (Europe) or TCGplayer (US), not eBay sold prices, and not UK-only. A UK-only eBay filter needs a paid data source.' }),
            status()),
          el('div', { style: 'display:grid;gap:8px;justify-items:end' }, el('span', { class: 'pill warn', text: 'Guide prices' }),
            el('button', { type: 'button', text: 'Refresh prices now', onclick: refresh }))),
        el('div', { class: 'row' },
          el('div', { style: 'flex:1;min-width:260px' }, el('strong', { text: 'Condition adjustments' }),
            el('p', { text: 'The free sources give one guide price per card. Lower conditions are estimated by multiplying it. These starting figures are rough guesses, not market data, so change them to suit what you see selling.' }),
            conditionForm())),
        el('div', { class: 'row' },
          el('div', null, el('strong', { text: 'Sample cards' }), el('p', { text: 'Ten example cards with made-up prices, so the app has something to show.' })),
          hasSample()
            ? el('button', { type: 'button', text: 'Remove sample cards', onclick: () => { removeSample(); render(); } })
            : el('button', { type: 'button', text: 'Add sample cards back', onclick: () => { restoreSample(); render(); } })),
        installRow(),
        el('div', { class: 'row' },
          el('div', null, el('strong', { text: 'Your data' }), el('p', { text: 'Cards are saved in this browser only. Clearing browser data, or using another device, will not show them. Download a copy if you want a backup.' })),
          el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' }, el('button', { type: 'button', text: 'Download CSV', onclick: downloadCsv }), clearBtn)))),
      el('p', { class: 'muted small', style: 'margin-top:16px;max-width:70ch', text: 'This project is not affiliated with or endorsed by any grading company or card publisher. Names are used only to describe cards and compatibility.' }));
  }

  function status() {
    const st = getStatus();
    return el('p', { class: 'small', role: 'status', style: 'color:' + (st && !st.ok ? 'var(--fail)' : 'var(--muted)'),
      text: st ? 'Last refresh ' + new Date(st.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ': ' + st.msg : 'Prices refresh automatically when you open the dashboard or portfolio.' });
  }
  async function refresh() { await refreshPrices(() => {}, true); render(); }
  function conditionForm() {
    const f = getConditionFactors();
    const inputs = CONDITION_ORDER.map((c) => el('div', null,
      el('label', { class: 'field', for: 'cf-' + c, text: c + ' ' + conditionName(c).toLowerCase() }),
      el('input', { id: 'cf-' + c, type: 'number', min: '1', max: '100', step: '1', value: String(Math.round(f[c] * 100)), disabled: c === 'NM' ? true : null })));
    return el('div', null,
      el('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:10px;align-items:end;margin:8px 0' }, inputs),
      el('p', { class: 'muted small', text: 'Percent of the Near mint price.' }),
      el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' },
        el('button', { type: 'button', text: 'Save adjustments', onclick: () => {
          const o = {};
          CONDITION_ORDER.forEach((c) => { const v = Number(document.getElementById('cf-' + c).value); o[c] = c === 'NM' ? 1 : (v >= 1 && v <= 100 ? v / 100 : CONDITION_DEFAULTS[c]); });
          setConditionFactors(o); render();
        } }),
        el('button', { type: 'button', class: 'quiet', text: 'Back to starting figures', onclick: () => { setConditionFactors(CONDITION_DEFAULTS); render(); } })));
  }

  function downloadCsv() {
    const cell = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const lines = [['Name', 'Set', 'Number', 'Type', 'Condition or grade', 'Quantity', 'Paid each', 'Market each', 'Value', 'Game'].map(cell).join(',')];
    getHoldings().forEach((h) => {
      const p = priceSeries(h)[0];
      lines.push([h.name, h.set, h.number, h.kind, h.kind === 'graded' ? h.company + ' ' + h.grade : (h.condition || ''), h.qty, h.paid.toFixed(2), p.toFixed(2), (p * h.qty).toFixed(2), gameLabel(h)].map(cell).join(','));
    });
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
    const a = el('a', { href: url, download: 'cardfolio-portfolio.csv' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  render();
}
