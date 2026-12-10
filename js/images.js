// What to draw for a card: your own scan first, then the database image, then placeholder art.
import { el } from './ui.js';
import { cardArt } from './cardart.js';
import { photoUrl } from './photos.js';
import { safeImg } from './cards.js';
import { tcgpUrls, validTcgp } from './catalog.js';

export function artContent(h, size) {
  const base = safeImg(h.img);
  const own = photoUrl(h.id);
  const chain = own ? [own] : base ? [base + '/' + (size || 'low') + '.webp'] : validTcgp(h.tcgp) ? tcgpUrls(h.tcgp) : [];
  if (!chain.length) return cardArt(h.id + h.name);
  let i = 0;
  const img = el('img', { src: chain[0], alt: '', decoding: 'async', loading: 'lazy' });
  img.addEventListener('error', () => { if (++i < chain.length) img.src = chain[i]; else img.replaceWith(cardArt(h.id + h.name)); });
  return img;
}
