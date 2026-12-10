// What to draw for a card: your own scan first, then the database image, then placeholder art.
import { el } from './ui.js';
import { cardArt } from './cardart.js';
import { photoUrl } from './photos.js';
import { safeImg } from './cards.js';

export function artContent(h, size) {
  const base = safeImg(h.img);
  const src = photoUrl(h.id) || (base ? base + '/' + (size || 'low') + '.webp' : null);
  if (!src) return cardArt(h.id + h.name);
  const img = el('img', { src, alt: '', decoding: 'async', loading: 'lazy' });
  img.addEventListener('error', () => img.replaceWith(cardArt(h.id + h.name)), { once: true });
  return img;
}
