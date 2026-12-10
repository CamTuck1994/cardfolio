import { el, kana } from '../ui.js';

export default function scan(root) {
  root.append(
    el('div', { class: 'page-head' }, el('div', null, el('h1', null, 'Scan a card', kana('スキャン')),
      el('p', { class: 'sub', text: 'Upload a photo and get the card’s market price for its condition.' }))),
    el('section', { class: 'panel stack' },
      el('div', null, el('span', { class: 'pill warn', text: 'Not built yet' })),
      el('h2', { text: 'What this page will do' }),
      el('p', { text: 'You will upload a photo of a card. The app will work out which card it is, estimate its condition, and show the market price from the same source your portfolio uses.' }),
      el('h3', { text: 'What it needs first' }),
      el('ul', { class: 'checklist' },
        el('li', { text: 'A card database, so a photo can be matched to a real card and its official image.' }),
        el('li', { text: 'Live price data, so the price shown is a real sold price and not a sample.' }),
        el('li', { text: 'An image-recognition service. This is the first part that is likely to cost money for each scan, so costs get checked before it is switched on.' })),
      el('p', { class: 'muted small', text: 'Condition from a photo will always be a rough guide. The app will say so on the result.' }),
      el('div', null, el('a', { class: 'btn', href: '#/portfolio', text: 'Add a card by hand instead' }))));
}
