// Stacked "sheets": each section pins near the top while the next one slides up over it.
// Pure CSS position:sticky does the pinning; a little script sets the pin offsets and adds the
// depth effect (the covered sheet recedes and dims). With reduced motion, sheets are plain blocks.
import { el } from './ui.js';

export function layerize(groups, opts) {
  const cls = (opts && opts.className) || '';
  const root = el('div', { class: 'layers ' + cls });
  const layers = groups.map((g, i) => el('section', { class: 'layer' + (g.cls ? ' ' + g.cls : ''), style: '--i:' + i, 'aria-label': g.label || null }, g.nodes));
  root.append(...layers);

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (n) => Math.max(0, Math.min(1, n));
  let raf = 0, ro = null;

  function flat() { root.classList.toggle('flat', reduce.matches); }

  function measure() {
    const vh = window.innerHeight, small = window.innerWidth < 600;
    const reserve = window.innerWidth <= 860 ? 84 : 16;   // phones have a tab bar along the bottom
    layers.forEach((L, i) => {
      // A sheet taller than the screen pins by its bottom edge, so all of it can be read.
      const want = (small ? 8 : 12) + i * (small ? 8 : 12);
      L.style.top = Math.min(want, vh - L.offsetHeight - reserve) + 'px';
    });
    paint();
  }
  function paint() {
    raf = 0;
    if (reduce.matches) { layers.forEach((L) => { L.style.transform = ''; L.style.removeProperty('--dim'); }); return; }
    const vh = window.innerHeight;
    layers.forEach((L, i) => {
      const next = layers[i + 1];
      let t = 0;
      if (next) {
        const pin = parseFloat(L.style.top) || 0, nextPin = parseFloat(next.style.top) || 0;
        const stuck = L.getBoundingClientRect().top <= pin + 1;
        if (stuck) t = clamp((vh - next.getBoundingClientRect().top) / Math.max(1, vh - nextPin));
      }
      L.style.transform = t ? 'scale(' + (1 - 0.045 * t).toFixed(4) + ')' : '';
      L.style.setProperty('--dim', (0.5 * t).toFixed(3));
    });
  }
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(paint); };
  const onChange = () => { flat(); measure(); };

  flat();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onChange);
  reduce.addEventListener('change', onChange);
  if ('ResizeObserver' in window) { ro = new ResizeObserver(measure); layers.forEach((L) => ro.observe(L)); }
  requestAnimationFrame(measure);

  return {
    el: root,
    destroy() {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onChange);
      reduce.removeEventListener('change', onChange);
      if (ro) ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
    }
  };
}
