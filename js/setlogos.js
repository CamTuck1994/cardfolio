// Set logos: a real logo where a free source has one (data/catalog/logos.json), otherwise a generated badge, so every set looks finished.
import { el } from './ui.js';

let cache = null;
export function loadLogos() {
  if (!cache) cache = fetch(new URL('../data/catalog/logos.json', import.meta.url), { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  return cache;
}
// "SV2a: Pokemon Card 151" -> "SV2a"; "Modern Horizons 3" -> "MH3"
export function badgeText(name) {
  const m = String(name).match(/^([A-Za-z0-9.\-]{1,7}):/);
  if (m) return m[1].toUpperCase();
  const ini = String(name).split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => (/^\d+$/.test(w) ? w : w[0].toUpperCase())).join('');
  return ini.slice(0, 5) || '?';
}
export const badge = (name) => el('span', { class: 'setbadge', 'aria-hidden': 'true', text: badgeText(name) });

// Returns an element now, and swaps in the real logo when it is known and loads.
export function setLogo(slug, group, logos) {
  const box = el('span', { class: 'setlogo', 'data-logo': 'badge' }, badge(group));
  const hit = logos && logos[slug] && logos[slug][group];
  if (hit) {
    const img = el('img', { src: hit[0], alt: '', decoding: 'async', class: hit[1] ? 'mono' : '' });   // not lazy: it loads before it is attached
    img.addEventListener('load', () => { box.dataset.logo = 'image'; box.classList.toggle('chip', !!hit[1]); box.replaceChildren(img); });
  }
  return box;
}
