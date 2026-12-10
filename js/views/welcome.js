import { el } from '../ui.js';
import { layerize } from '../layers.js';
import { getHoldings } from '../store.js';
import { artContent } from '../images.js';

// A scrolling tour made of stacked sheets. Nothing here is a made-up statistic.
export default function welcome(root) {
  const cards = getHoldings().slice(0, 3);
  const fan = el('div', { class: 'fan', 'aria-hidden': 'true' }, cards.map((h) => el('div', { class: 'art' }, artContent(h, 'high'))));

  const cta = (...kids) => el('div', { class: 'w-cta' }, ...kids);
  const lay = layerize([
    { label: 'Welcome', nodes: [el('div', { class: 'w-split' },
      el('div', null,
        el('h1', { class: 'w-h1', text: 'Know what your collection is worth.' }),
        el('p', { class: 'w-lead', text: 'Track every raw and graded card, see real card images, and check centring against each grader’s published limits.' }),
        cta(el('a', { class: 'btn primary', href: '#/dashboard', text: 'Open the dashboard' }), el('a', { class: 'btn', href: '#/grade', text: 'Try the centring tool' }))),
      fan)] },
    { label: 'Portfolio', nodes: [el('div', { class: 'w-split' },
      el('div', null,
        el('h2', { class: 'w-h2', text: 'Raw and graded, kept apart.' }),
        el('p', { class: 'w-lead', text: 'Raw cards sit by condition. Graded cards sit by grader and grade. Each price sits next to its own kind.' }),
        el('ul', { class: 'w-list' },
          el('li', { text: 'Search a card by name and its set, number and image fill in.' }),
          el('li', { text: 'Add your own scan or photo to any card. It stays in your browser.' }),
          el('li', { text: 'A value chart of the whole collection on the dashboard.' })),
        cta(el('a', { class: 'btn primary', href: '#/portfolio', text: 'See the portfolio' }))),
      el('div', { class: 'stat-row' },
        el('div', { class: 'stat' }, el('span', { class: 'lbl', text: 'Cards' }), el('span', { class: 'val', text: String(getHoldings().length) }), el('span', { class: 'lbl', text: 'in this browser' })),
        el('div', { class: 'stat' }, el('span', { class: 'lbl', text: 'Prices' }), el('span', { class: 'val', text: 'Guide' }), el('span', { class: 'lbl', text: 'Cardmarket and TCGplayer, in pounds' }))))] },
    { label: 'Centring', nodes: [el('div', { class: 'w-split' },
      el('div', { class: 'mini-center', 'aria-hidden': 'true' },
        el('div', { class: 'inner' }),
        el('i', { class: 'v ok', style: 'left:14%' }), el('i', { class: 'v no', style: 'right:9%' }),
        el('i', { class: 'h ok', style: 'top:11%' }), el('i', { class: 'h ok', style: 'bottom:11%' })),
      el('div', null,
        el('h2', { class: 'w-h2', text: 'See if your centring makes the grade.' }),
        el('p', { class: 'w-lead', text: 'Drag the guides onto a photo of your card. Green lines are inside a grader’s published limits and red lines are outside them.' }),
        el('ul', { class: 'w-list' },
          el('li', { text: 'PSA, BGS, CGC, SGC, TAG and ACE, with editable figures and source links.' }),
          el('li', { text: 'Centring only. It is not a full grade prediction.' })),
        cta(el('a', { class: 'btn primary', href: '#/grade', text: 'Open the centring tool' }))))] },
    { label: 'Status', nodes: [el('div', null,
      el('h2', { class: 'w-h2', text: 'An early version, built in the open.' }),
      el('p', { class: 'w-lead', text: 'Raw cards you add use guide prices from Cardmarket and TCGplayer. They are not eBay sold prices yet. Graded prices, photo scanning and accounts are next on the list.' }),
      cta(el('a', { class: 'btn primary', href: '#/dashboard', text: 'Open the dashboard' })))] }
  ]);
  const page = el('div', { class: 'welcome' }, lay.el);
  root.append(page);
  return () => lay.destroy();
}
