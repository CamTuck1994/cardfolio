import { el, gbp } from '../ui.js';
import { getHoldings, hasSample, removeSample, restoreSample, clearAll } from '../store.js';
import { source, priceSeries } from '../prices.js';
import { getTheme, setTheme } from '../theme.js';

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
      el('div', { class: 'page-head' }, el('div', null, el('h1', { text: 'Settings' }))),
      el('section', { class: 'panel' }, el('div', { class: 'rows' },
        el('div', { class: 'row' },
          el('div', null, el('strong', { text: 'Theme' }), el('p', { text: 'Follow your device, or pick light or dark.' })),
          el('div', { class: 'seg', role: 'group', 'aria-label': 'Theme' },
            [['system', 'Device'], ['light', 'Light'], ['dark', 'Dark']].map(([id, label]) =>
              el('button', { type: 'button', 'aria-pressed': String(theme === id), text: label, onclick: () => { setTheme(id); render(); } })))),
        el('div', { class: 'row' },
          el('div', null, el('strong', { text: 'Price source' }), el('p', { text: source.name + '. ' + source.note }),
            el('p', { text: 'Prices will be worldwide sold prices converted to pounds. A UK-only filter needs a paid data source and is not available yet.' })),
          el('span', { class: 'pill warn', text: 'Sample' })),
        el('div', { class: 'row' },
          el('div', null, el('strong', { text: 'Sample cards' }), el('p', { text: 'Ten example cards with made-up prices, so the app has something to show.' })),
          hasSample()
            ? el('button', { type: 'button', text: 'Remove sample cards', onclick: () => { removeSample(); render(); } })
            : el('button', { type: 'button', text: 'Add sample cards back', onclick: () => { restoreSample(); render(); } })),
        el('div', { class: 'row' },
          el('div', null, el('strong', { text: 'Your data' }), el('p', { text: 'Cards are saved in this browser only. Clearing browser data, or using another device, will not show them. Download a copy if you want a backup.' })),
          el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' }, el('button', { type: 'button', text: 'Download CSV', onclick: downloadCsv }), clearBtn)))),
      el('p', { class: 'muted small', style: 'margin-top:16px;max-width:70ch', text: 'This project is not affiliated with or endorsed by any grading company or card publisher. Names are used only to describe cards and compatibility.' }));
  }

  function downloadCsv() {
    const cell = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const lines = [['Name', 'Set', 'Number', 'Type', 'Condition or grade', 'Quantity', 'Paid each', 'Market each', 'Value'].map(cell).join(',')];
    getHoldings().forEach((h) => {
      const p = priceSeries(h)[0];
      lines.push([h.name, h.set, h.number, h.kind, h.kind === 'graded' ? h.company + ' ' + h.grade : h.condition, h.qty, h.paid.toFixed(2), p.toFixed(2), (p * h.qty).toFixed(2)].map(cell).join(','));
    });
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
    const a = el('a', { href: url, download: 'cardfolio-portfolio.csv' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  render();
}
