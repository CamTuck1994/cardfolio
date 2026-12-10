// A small SVG line and area chart: hairline grid, 2px lines, end dots with a surface ring,
// a crosshair with one tooltip for every series, and keyboard support.
import { shortDate, gbp } from './ui.js';

const NS = 'http://www.w3.org/2000/svg';
function s(tag, attrs, parent) {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
}

function niceScale(maxValue) {
  if (!(maxValue > 0)) return { max: 1, step: 0.25 };
  const raw = maxValue / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  return { max: Math.ceil(maxValue / step) * step, step };
}
function axisLabel(v) {
  if (v >= 10000) return '£' + (v / 1000) + 'K';
  return '£' + v.toLocaleString('en-GB', { maximumFractionDigits: 2 });
}
function xLabel(d, long) {
  return long
    ? d.toLocaleDateString('en-GB', { month: 'short', year: '2-digit' })
    : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

// cfg: { rows:[{t:Date, ...numbers}], keys:[{key,name,color,area?,step?}], label }
export function mountChart(host, cfg) {
  host.classList.add('viz');
  host.textContent = '';
  const H = cfg.height || 280;
  const M = { l: 50, r: 14, t: 10, b: 26 };
  const svg = s('svg', { role: 'img', tabindex: '0', 'aria-label': cfg.label || 'Chart', height: H });
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.hidden = true;
  host.append(svg, tip);
  const rows = cfg.rows;
  const n = rows.length;
  let sel = -1;
  let W = 0, pw = 0, ph = 0, max = 1;
  let cross, dots = [];

  const px = (i) => M.l + (n === 1 ? pw / 2 : (i / (n - 1)) * pw);
  const py = (v) => M.t + ph - (v / max) * ph;

  function draw() {
    W = host.clientWidth;
    if (W < 40) return;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('width', W);
    svg.textContent = '';
    pw = W - M.l - M.r;
    ph = H - M.t - M.b;
    let top = 0;
    rows.forEach((r) => cfg.keys.forEach((k) => { if (r[k.key] > top) top = r[k.key]; }));
    const sc = niceScale(top);
    max = sc.max;
    for (let v = 0; v <= max + 1e-9; v += sc.step) {
      const y = py(v);
      s('line', { x1: M.l, x2: W - M.r, y1: y, y2: y, class: v === 0 ? 'base' : 'grid' }, svg);
      const t = s('text', { x: M.l - 8, y: y + 4, 'text-anchor': 'end', class: 'tick' }, svg);
      t.textContent = axisLabel(Math.round(v * 100) / 100);
    }
    const long = n > 200;
    const count = Math.max(2, Math.min(5, Math.floor(pw / 90)));
    for (let j = 0; j < count; j++) {
      const i = Math.round((j / (count - 1)) * (n - 1));
      const anchor = j === 0 ? 'start' : j === count - 1 ? 'end' : 'middle';
      const t = s('text', { x: px(i), y: H - 6, 'text-anchor': anchor, class: 'tick' }, svg);
      t.textContent = xLabel(rows[i].t, long);
    }
    cfg.keys.forEach((k) => {
      let d = '';
      rows.forEach((r, i) => {
        const x = px(i), y = py(r[k.key]);
        if (i === 0) d += 'M' + x + ' ' + y;
        else if (k.step) d += ' H' + x + ' V' + y;
        else d += ' L' + x + ' ' + y;
      });
      if (k.area) {
        s('path', { d: d + ' L' + px(n - 1) + ' ' + py(0) + ' L' + px(0) + ' ' + py(0) + ' Z', fill: k.color, 'fill-opacity': '0.1' }, svg);
      }
      s('path', { d, fill: 'none', stroke: k.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
      s('circle', { cx: px(n - 1), cy: py(rows[n - 1][k.key]), r: 4, fill: k.color, stroke: 'var(--surface)', 'stroke-width': 2 }, svg);
    });
    cross = s('line', { y1: M.t, y2: M.t + ph, class: 'cross', visibility: 'hidden' }, svg);
    dots = cfg.keys.map((k) => s('circle', { r: 4, fill: k.color, stroke: 'var(--surface)', 'stroke-width': 2, visibility: 'hidden' }, svg));
    const hit = s('rect', { x: M.l, y: M.t, width: pw, height: ph, fill: 'transparent' }, svg);
    hit.addEventListener('pointermove', (e) => {
      const r = svg.getBoundingClientRect();
      const x = e.clientX - r.left - M.l;
      show(Math.max(0, Math.min(n - 1, Math.round((x / pw) * (n - 1)))));
    });
    hit.addEventListener('pointerleave', hide);
    if (sel >= 0) show(sel);
  }

  function show(i) {
    sel = i;
    const x = px(i);
    cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible');
    tip.textContent = '';
    const d = document.createElement('p');
    d.className = 'd';
    d.textContent = shortDate(rows[i].t);
    tip.append(d);
    // the last key is the headline series, so it is listed first
    cfg.keys.map((k, j) => j).reverse().forEach((j) => {
      const k = cfg.keys[j];
      dots[j].setAttribute('cx', x); dots[j].setAttribute('cy', py(rows[i][k.key])); dots[j].setAttribute('visibility', 'visible');
      const row = document.createElement('div');
      row.className = 'r';
      const key = document.createElement('span'); key.className = 'k'; key.style.borderTopColor = k.color;
      const val = document.createElement('strong'); val.textContent = gbp(rows[i][k.key]);
      const nm = document.createElement('span'); nm.className = 'n'; nm.textContent = k.name;
      row.append(key, val, nm);
      tip.append(row);
    });
    tip.hidden = false;
    const tw = tip.offsetWidth;
    tip.style.top = '8px';
    tip.style.left = (x + 14 + tw > W ? Math.max(0, x - 14 - tw) : x + 14) + 'px';
  }
  function hide() {
    sel = -1;
    if (cross) cross.setAttribute('visibility', 'hidden');
    dots.forEach((c) => c.setAttribute('visibility', 'hidden'));
    tip.hidden = true;
  }
  svg.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      show(Math.max(0, Math.min(n - 1, (sel < 0 ? n - 1 : sel) + (e.key === 'ArrowRight' ? 1 : -1))));
    } else if (e.key === 'Escape') hide();
  });
  svg.addEventListener('focus', () => { if (sel < 0) show(n - 1); });
  svg.addEventListener('blur', hide);

  const ro = window.ResizeObserver ? new ResizeObserver(() => draw()) : null;
  if (ro) ro.observe(host);
  draw();
  return { destroy() { if (ro) ro.disconnect(); host.textContent = ''; } };
}
