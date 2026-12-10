// Grade estimate page. Today this measures centring only.
// Corners, edges and surface are not assessed yet, so a pass here is not a grade prediction.
const TEMPLATE = `
  <div class="page-head">
    <div>
      <h1>Grade estimate</h1>
      <p class="sub">Photograph a card straight on, drag the guides onto its edges and its printed border, and see whether the centring sits inside each grader's published limits. Photos stay in your browser and are never uploaded.</p>
    </div>
  </div>
  <div class="grade-layout">
    <section aria-labelledby="stage-h">
      <h2 id="stage-h" class="sr">Measure a card</h2>
      <div class="gtoolbar">
        <div class="seg" role="group" aria-label="Card side">
          <button type="button" id="side-front" aria-pressed="false">Front</button>
          <button type="button" id="side-back" aria-pressed="true">Back</button>
        </div>
        <input class="sr" type="file" id="up-front" accept="image/*">
        <label class="btn" id="lbl-front" for="up-front">Upload front photo</label>
        <input class="sr" type="file" id="up-back" accept="image/*">
        <label class="btn primary" id="lbl-back" for="up-back">Upload back photo</label>
        <button type="button" id="reset-guides">Reset guides</button>
        <button type="button" id="use-samples">Use sample cards</button>
      </div>
      <div class="well" id="well">
        <canvas id="stage" tabindex="0" aria-label="Card photo with measuring guides. Drag a guide, or use the arrow keys to move the selected one."></canvas>
        <canvas id="loupe" width="300" height="300" aria-hidden="true"></canvas>
      </div>
      <p class="note" id="banner" hidden></p>
      <p class="hint">White dashed guides mark the outer edge of the card. Coloured guides mark where the printed border meets the artwork. Drag a guide, or press the arrow keys to nudge the selected one and [ and ] to switch guides. <span class="selname" id="selname" aria-live="polite"></span></p>
      <p class="hint" id="msg" aria-live="polite"></p>
    </section>
    <aside class="stack" aria-label="Results">
      <div class="panel">
        <label class="field" for="target">Colour the guides for</label>
        <select id="target"></select>
        <p class="limits" id="limits"></p>
      </div>
      <div class="panel">
        <h2>Your measurements</h2>
        <table>
          <thead><tr><th></th><th>Left / right</th><th>Top / bottom</th></tr></thead>
          <tbody id="readout"></tbody>
        </table>
      </div>
      <div class="panel">
        <h2>What centring allows</h2>
        <ul class="verdicts" id="verdicts"></ul>
        <p class="hint">Centring is one of four things graders judge. Corners, edges and surface are not assessed here, so this is not a grade prediction.</p>
      </div>
    </aside>
  </div>
  <section aria-labelledby="cards-h">
    <h2 id="cards-h" style="margin-top:28px">Grader by grader</h2>
    <div class="crit-cards" id="cards"></div>
  </section>
  <details class="crit" id="editor">
    <summary>Edit the criteria</summary>
    <p class="hint">Published figures change and sources disagree, so check the grader's own page and correct anything here. A value of 55 means 55/45. Leave the back blank where no back figure is published. Changes are kept in this browser.</p>
    <div class="crit-edit" id="edit"></div>
    <button type="button" id="reset-crit">Restore the starting figures</button>
  </details>
  <section class="src" aria-labelledby="src-h">
    <h2 id="src-h">Where the starting figures came from</h2>
    <p>Compiled in December 2026 from third-party guides, not from the graders themselves. Where they conflicted, the figure is marked as uncertain on its card.</p>
    <ul>
      <li><a href="https://blakecrosley.com/blog/how-card-centering-is-judged">How card centering is judged, and how to measure it</a></li>
      <li><a href="https://cardgrade.io/tools/centering">Centering requirements by grader (cardgrade.io)</a></li>
      <li><a href="https://pregradecards.com/blog/card-centering-guide-2026-psa-bgs-cgc-centering-requirements">Card centering guide 2026 (pregradecards.com)</a></li>
      <li><a href="https://blog.acegrading.com/?p=33">How ACE Grading measures centering (ACE blog)</a></li>
    </ul>
  </section>`;

export default function grade(root) {
  const host = document.createElement('div');
  host.innerHTML = TEMPLATE; // static markup only
  root.append(host);
  const $ = (id) => host.querySelector('#' + id);

  const KEYS = ['oL', 'oR', 'oT', 'oB', 'iL', 'iR', 'iT', 'iB'];
  const LABEL = { oL: 'Outer left edge', oR: 'Outer right edge', oT: 'Outer top edge', oB: 'Outer bottom edge', iL: 'Inner left border', iR: 'Inner right border', iT: 'Inner top border', iB: 'Inner bottom border' };
  const COL = { pass: '#22D17F', fail: '#FF5A52', neutral: '#5AB0FF' };
  const GAP = 0.003;
  const CRIT_KEY = 'centring-criteria-v1';

  const DEFAULTS = [
    { id: 'psa', name: 'PSA', conf: 'good', note: 'PSA lists 55/45 for a 10. Older guides still quote 60/40.',
      tiers: [{ g: '10', f: 55, b: 75 }, { g: '9', f: 60, b: 90 }, { g: '8', f: 65, b: 90 }] },
    { id: 'bgs', name: 'BGS', conf: 'good', note: 'Centring sub-grade only. The overall BGS grade averages four sub-grades.',
      tiers: [{ g: '10', f: 50, b: 55 }, { g: '9.5', f: 55, b: 60 }, { g: '9', f: 60, b: 70 }, { g: '8.5', f: 60, b: 80 }] },
    { id: 'cgc', name: 'CGC', conf: 'low', note: 'Sources disagree on CGC backs, and CGC publishes few trading card figures below a 10.',
      tiers: [{ g: '10', f: 55, b: 60 }, { g: '9', f: 65, b: 70 }, { g: '8', f: 70, b: null }] },
    { id: 'sgc', name: 'SGC', conf: 'mixed', note: 'SGC publishes no back figure at any grade.',
      tiers: [{ g: '10', f: 55, b: null }, { g: '9', f: 60, b: null }] },
    { id: 'tag', name: 'TAG', conf: 'mixed', note: 'Some sources quote 51/49 for a TAG Pristine. These are the Gem Mint figures.',
      tiers: [{ g: '10', f: 55, b: 65 }, { g: '9', f: 60, b: 75 }, { g: '8', f: 65, b: null }] },
    { id: 'ace', name: 'ACE', conf: 'low', note: 'One source quotes under 60/40 for an ACE 10, another quotes 50/50 within 2%. ACE gives no back figure for a 10. Check ACE’s own page and edit these numbers.',
      tiers: [{ g: '10', f: 60, b: null, strict: true }] }
  ];
  const CONF = { good: ['Sources agree', 'pass'], mixed: ['Some disagreement', 'warn'], low: ['Uncertain', 'fail'] };

  const clone = (o) => JSON.parse(JSON.stringify(o));
  function loadCrit() {
    const c = clone(DEFAULTS);
    try {
      const raw = localStorage.getItem(CRIT_KEY);
      if (!raw) return c;
      const saved = JSON.parse(raw);
      c.forEach((co) => {
        const sc = saved[co.id];
        if (sc && sc.length === co.tiers.length) {
          co.tiers.forEach((t, i) => {
            if (sc[i] && typeof sc[i].f === 'number') { t.f = sc[i].f; t.b = typeof sc[i].b === 'number' ? sc[i].b : null; }
          });
        }
      });
    } catch (e) { /* ignore */ }
    return c;
  }
  function saveCrit() {
    try {
      const o = {};
      crit.forEach((co) => { o[co.id] = co.tiers.map((t) => ({ f: t.f, b: t.b })); });
      localStorage.setItem(CRIT_KEY, JSON.stringify(o));
    } catch (e) { /* ignore */ }
  }
  let crit = loadCrit();

  // sample cards, drawn here so the page opens in a working state
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function makeSample(kind) {
    const cv = document.createElement('canvas'); cv.width = 800; cv.height = 1100;
    const c = cv.getContext('2d');
    const bg = c.createLinearGradient(0, 0, 800, 1100); bg.addColorStop(0, '#2B3238'); bg.addColorStop(1, '#1B2024');
    c.fillStyle = bg; c.fillRect(0, 0, 800, 1100);
    if (kind === 'front') {
      const cg = c.createLinearGradient(40, 50, 760, 1050); cg.addColorStop(0, '#F3C842'); cg.addColorStop(1, '#E0A21A');
      rr(c, 40, 50, 720, 1000, 28); c.fillStyle = cg; c.fill();
      const ag = c.createLinearGradient(0, 112, 0, 992); ag.addColorStop(0, '#7FD3E8'); ag.addColorStop(0.6, '#E9F6F2'); ag.addColorStop(1, '#2E6F8E');
      c.fillStyle = ag; c.fillRect(86, 112, 640, 880);
      c.fillStyle = '#FFC857'; c.beginPath(); c.arc(520, 330, 92, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#2F5D7C'; c.beginPath(); c.moveTo(86, 820); c.lineTo(300, 520); c.lineTo(470, 760); c.lineTo(600, 600); c.lineTo(726, 820); c.lineTo(726, 992); c.lineTo(86, 992); c.closePath(); c.fill();
      c.fillStyle = '#1F4560'; c.beginPath(); c.moveTo(86, 900); c.lineTo(250, 740); c.lineTo(420, 900); c.lineTo(560, 780); c.lineTo(726, 930); c.lineTo(726, 992); c.lineTo(86, 992); c.closePath(); c.fill();
      c.strokeStyle = '#7A5A10'; c.lineWidth = 3; c.strokeRect(86, 112, 640, 880);
      c.fillStyle = '#FFFFFF'; c.font = '600 26px sans-serif'; c.textAlign = 'center';
      c.fillText('Sample card drawn by this page', 406, 952);
    } else {
      // An original card back: white body, grey diamond lattice, diamond emblem. Not any real card's back.
      const bgc = c.createLinearGradient(40, 50, 760, 1050); bgc.addColorStop(0, '#F3F4F8'); bgc.addColorStop(1, '#D5D9E6');
      rr(c, 40, 50, 720, 1000, 28); c.fillStyle = bgc; c.fill();
      c.fillStyle = '#FFFFFF'; c.fillRect(76, 100, 640, 880);
      c.save(); c.beginPath(); c.rect(76, 100, 640, 880); c.clip();
      c.strokeStyle = 'rgba(120,130,165,.40)'; c.lineWidth = 3;
      for (let k = -1100; k < 1400; k += 80) {
        c.beginPath(); c.moveTo(76 + k, 100); c.lineTo(76 + k + 880, 980); c.stroke();
        c.beginPath(); c.moveTo(76 + k + 880, 100); c.lineTo(76 + k, 980); c.stroke();
      }
      c.restore();
      c.strokeStyle = '#8A93AE'; c.lineWidth = 4; c.strokeRect(76, 100, 640, 880);
      for (let i = 1; i <= 4; i++) {
        const r = 40 + i * 52;
        c.beginPath(); c.moveTo(396, 540 - r); c.lineTo(396 + r * 0.72, 540); c.lineTo(396, 540 + r); c.lineTo(396 - r * 0.72, 540); c.closePath();
        c.fillStyle = i % 2 ? '#FFFFFF' : '#E3E6F0'; c.fill(); c.strokeStyle = '#8A93AE'; c.lineWidth = 3; c.stroke();
      }
      c.fillStyle = '#8A93AE'; c.beginPath(); c.arc(396, 540, 16, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#4A5270'; c.font = '600 26px sans-serif'; c.textAlign = 'center';
      c.fillText('Sample back, drawn by this page', 396, 940);
    }
    return cv;
  }
  function sampleSide(kind) {
    return { state: 'sample', touched: true, src: makeSample(kind), w: 800, h: 1100,
      g: kind === 'front'
        ? { oL: 40 / 800, oR: 760 / 800, oT: 50 / 1100, oB: 1050 / 1100, iL: 86 / 800, iR: 726 / 800, iT: 112 / 1100, iB: 992 / 1100 }
        : { oL: 40 / 800, oR: 760 / 800, oT: 50 / 1100, oB: 1050 / 1100, iL: 76 / 800, iR: 716 / 800, iT: 100 / 1100, iB: 980 / 1100 } };
  }
  const defaultGuides = () => ({ oL: .06, oR: .94, oT: .05, oB: .95, iL: .14, iR: .86, iT: .11, iB: .89 });
  const emptySide = () => ({ state: 'empty', touched: false, src: null, w: 720, h: 1000, g: defaultGuides() });

  let sides = { front: sampleSide('front'), back: sampleSide('back') };
  let side = 'back', sel = 'iL', drag = null;
  let cssW = 0, cssH = 0, dpr = 1;
  const canvas = $('stage'), well = $('well'), loupe = $('loupe');
  const cur = () => sides[side];
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

  // measuring
  function measure(s) {
    if (!s || s.state === 'empty' || !s.touched) return null;
    const g = s.g, l = g.iL - g.oL, r = g.oR - g.iR, t = g.iT - g.oT, b = g.oB - g.iB;
    if (l <= 0 || r <= 0 || t <= 0 || b <= 0) return null;
    return { l, r, t, b, lr: Math.max(l, r) / (l + r) * 100, tb: Math.max(t, b) / (t + b) * 100 };
  }
  const r1 = (v) => Math.round(v * 10) / 10;
  const within = (v, lim, strict) => { v = r1(v); return strict ? v < lim : v <= lim; };
  const ratio = (v) => r1(v).toFixed(1) + ' / ' + r1(100 - v).toFixed(1);
  const limText = (lim, strict) => (strict ? 'under ' : '') + lim + '/' + (100 - lim);

  function targetTier() {
    const p = $('target').value.split(':');
    const co = crit.filter((c) => c.id === p[0])[0] || crit[0];
    return { co, tier: co.tiers[+p[1]] || co.tiers[0] };
  }
  function axisState(sideKey) {
    const m = measure(sides[sideKey]), t = targetTier();
    const lim = t.tier[sideKey === 'front' ? 'f' : 'b'];
    if (!m || lim == null) return { lr: 'neutral', tb: 'neutral' };
    return { lr: within(m.lr, lim, t.tier.strict) ? 'pass' : 'fail', tb: within(m.tb, lim, t.tier.strict) ? 'pass' : 'fail' };
  }
  function evalTier(t) {
    const fm = measure(sides.front), bm = measure(sides.back);
    const f = fm ? (within(fm.lr, t.f, t.strict) && within(fm.tb, t.f, t.strict)) : null;
    let bState = 'na';
    if (t.b != null) bState = bm ? ((within(bm.lr, t.b) && within(bm.tb, t.b)) ? 'pass' : 'fail') : 'unmeasured';
    let status;
    if (f === null) status = 'nofront';
    else if (!f || bState === 'fail') status = 'fail';
    else if (bState === 'unmeasured') status = 'passFront';
    else status = 'pass';
    return { status, bState };
  }
  function bestTier(co) {
    for (let i = 0; i < co.tiers.length; i++) {
      const e = evalTier(co.tiers[i]);
      if (e.status === 'pass' || e.status === 'passFront') return { idx: i, partial: e.status === 'passFront' };
    }
    return { idx: -1, partial: false };
  }

  // drawing
  function paintGuides(ctx, mx, my, W, H, lw, grips) {
    const s = cur(), g = s.g, ax = axisState(side);
    KEYS.forEach((k) => {
      const v = g[k], vert = (k.charAt(1) === 'L' || k.charAt(1) === 'R'), outer = k.charAt(0) === 'o';
      const col = outer ? '#FFFFFF' : COL[vert ? ax.lr : ax.tb];
      ctx.beginPath();
      if (vert) { const x = mx(v); ctx.moveTo(x, 0); ctx.lineTo(x, H); } else { const y = my(v); ctx.moveTo(0, y); ctx.lineTo(W, y); }
      ctx.setLineDash(outer ? [9 * lw, 6 * lw] : []);
      ctx.lineWidth = (k === sel ? 5 : 4) * lw; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.stroke();
      ctx.lineWidth = (k === sel ? 3 : 2) * lw; ctx.strokeStyle = col; ctx.stroke();
      ctx.setLineDash([]);
      if (grips) {
        const gx = vert ? mx(v) : W * (outer ? .3 : .7), gy = vert ? H * (outer ? .3 : .7) : my(v);
        ctx.beginPath(); ctx.arc(gx, gy, k === sel ? 9 : 7, 0, Math.PI * 2);
        ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.stroke();
      }
    });
  }
  function draw() {
    const s = cur(), ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    if (s.src) {
      ctx.drawImage(s.src, 0, 0, cssW, cssH);
      paintGuides(ctx, (n) => n * cssW, (n) => n * cssH, cssW, cssH, 1, true);
    } else {
      ctx.fillStyle = css('--surface'); ctx.fillRect(0, 0, cssW, cssH);
      ctx.fillStyle = css('--muted'); ctx.font = '500 16px ' + css('--body'); ctx.textAlign = 'center';
      ctx.fillText('No ' + side + ' photo yet', cssW / 2, cssH / 2 - 8);
      ctx.fillText('Drop an image here or use Upload', cssW / 2, cssH / 2 + 16);
    }
  }
  function drawLoupe(px, py) {
    const s = cur(); if (!s.src) return;
    const Z = 6, L = 300, ctx = loupe.getContext('2d');
    const k = s.w / cssW, rw = (150 / Z) * k;
    const ix = px * k, iy = py * k, rx = ix - rw / 2, ry = iy - rw / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, L, L);
    ctx.drawImage(s.src, rx, ry, rw, rw, 0, 0, L, L);
    paintGuides(ctx, (n) => (n * s.w - rx) / rw * L, (n) => (n * s.h - ry) / rw * L, L, L, 1, false);
    ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1; ctx.beginPath();
    ctx.moveTo(L / 2 - 10, L / 2); ctx.lineTo(L / 2 + 10, L / 2); ctx.moveTo(L / 2, L / 2 - 10); ctx.lineTo(L / 2, L / 2 + 10); ctx.stroke();
  }
  function fit() {
    const s = cur(), wrapW = Math.max(200, well.clientWidth - 24);
    const maxH = Math.max(340, Math.min(window.innerHeight * 0.78, 900));
    const sc = Math.min(wrapW / s.w, maxH / s.h);
    cssW = Math.floor(s.w * sc); cssH = Math.floor(s.h * sc);
    dpr = window.devicePixelRatio || 1;
    canvas.style.width = cssW + 'px'; canvas.style.height = cssH + 'px';
    canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
    draw();
  }

  // pointer and keyboard
  const pt = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const isVert = (k) => k.charAt(1) === 'L' || k.charAt(1) === 'R';
  function hit(p, touch) {
    const s = cur(); if (!s.src) return null;
    let best = null, bd = touch ? 24 : 11;
    KEYS.forEach((k) => {
      const d = isVert(k) ? Math.abs(p.x - s.g[k] * cssW) : Math.abs(p.y - s.g[k] * cssH);
      if (d < bd || (d === bd && best && k.charAt(0) === 'i')) { bd = d; best = k; }
    });
    return best;
  }
  function bounds(k) {
    const g = cur().g;
    switch (k) {
      case 'oL': return [0, g.iL - GAP]; case 'iL': return [g.oL + GAP, g.iR - GAP];
      case 'iR': return [g.iL + GAP, g.oR - GAP]; case 'oR': return [g.iR + GAP, 1];
      case 'oT': return [0, g.iT - GAP]; case 'iT': return [g.oT + GAP, g.iB - GAP];
      case 'iB': return [g.iT + GAP, g.oB - GAP]; default: return [g.iB + GAP, 1];
    }
  }
  let pending = false;
  function refresh() {
    draw();
    if (!pending) { pending = true; requestAnimationFrame(() => { pending = false; renderPanels(); }); }
  }
  function setLine(k, v) {
    const b = bounds(k), s = cur();
    s.g[k] = Math.min(b[1], Math.max(b[0], v));
    s.touched = true;
    refresh();
  }
  function moveTo(p) {
    setLine(drag, isVert(drag) ? p.x / cssW : p.y / cssH);
    loupe.style.display = 'block';
    loupe.className = p.x > cssW / 2 ? 'left' : 'right';
    drawLoupe(p.x, p.y);
    $('selname').textContent = 'Selected: ' + LABEL[sel] + '.';
  }
  canvas.addEventListener('pointerdown', (e) => {
    const p = pt(e), k = hit(p, e.pointerType === 'touch');
    if (!k) return;
    sel = k; drag = k;
    try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
    e.preventDefault(); moveTo(p);
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pt(e);
    if (drag) { moveTo(p); return; }
    const k = hit(p, false);
    canvas.style.cursor = k ? (isVert(k) ? 'ew-resize' : 'ns-resize') : 'default';
  });
  const endDrag = () => { drag = null; loupe.style.display = 'none'; draw(); };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('keydown', (e) => {
    const s = cur(); if (!s.src) return;
    const i = KEYS.indexOf(sel), step = e.shiftKey ? 0.005 : 0.001;
    if (e.key === ']') sel = KEYS[(i + 1) % 8];
    else if (e.key === '[') sel = KEYS[(i + 7) % 8];
    else if (isVert(sel) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) setLine(sel, s.g[sel] + (e.key === 'ArrowRight' ? step : -step));
    else if (!isVert(sel) && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) setLine(sel, s.g[sel] + (e.key === 'ArrowDown' ? step : -step));
    else return;
    e.preventDefault();
    $('selname').textContent = 'Selected: ' + LABEL[sel] + '.';
    draw();
  });

  // loading photos
  function loadFile(file, which) {
    const msg = $('msg');
    if (!file) return;
    if (!/^image\//.test(file.type)) { msg.textContent = 'That file is not an image. Use a JPG, PNG or WebP photo.'; return; }
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const w = img.naturalWidth, h = img.naturalHeight, sc = Math.min(1, 2400 / Math.max(w, h));
      const cv = document.createElement('canvas'); cv.width = Math.round(w * sc); cv.height = Math.round(h * sc);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      const other = which === 'front' ? 'back' : 'front';
      sides[which] = { state: 'photo', touched: false, src: cv, w: cv.width, h: cv.height, g: defaultGuides() };
      if (sides[other].state === 'sample') sides[other] = emptySide();
      side = which; sel = 'oL';
      msg.textContent = 'Loaded ' + which + ' photo. Drag each guide onto the card to start measuring.';
      syncSide(); fit(); renderPanels();
    };
    img.onerror = () => { URL.revokeObjectURL(url); msg.textContent = 'That image could not be read. Try a different file.'; };
    img.src = url;
  }
  $('up-front').addEventListener('change', (e) => { loadFile(e.target.files[0], 'front'); e.target.value = ''; });
  $('up-back').addEventListener('change', (e) => { loadFile(e.target.files[0], 'back'); e.target.value = ''; });
  well.addEventListener('dragover', (e) => e.preventDefault());
  well.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer && e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0], side); });

  function syncSide() {
    $('side-front').setAttribute('aria-pressed', String(side === 'front'));
    $('side-back').setAttribute('aria-pressed', String(side === 'back'));
    $('lbl-front').classList.toggle('primary', side === 'front');
    $('lbl-back').classList.toggle('primary', side === 'back');
    $('selname').textContent = 'Selected: ' + LABEL[sel] + '.';
  }
  $('side-front').addEventListener('click', () => { side = 'front'; syncSide(); fit(); renderPanels(); });
  $('side-back').addEventListener('click', () => { side = 'back'; syncSide(); fit(); renderPanels(); });
  $('reset-guides').addEventListener('click', () => {
    const s = cur();
    if (s.state === 'sample') sides[side] = sampleSide(side);
    else if (s.state === 'photo') { s.g = defaultGuides(); s.touched = false; }
    fit(); renderPanels();
  });
  $('use-samples').addEventListener('click', () => {
    sides = { front: sampleSide('front'), back: sampleSide('back') };
    $('msg').textContent = 'Sample cards restored.';
    fit(); renderPanels();
  });

  // panels
  function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  const pill = (kind, text) => el('span', 'pill ' + kind, text);

  function readoutCell(sideKey, axis) {
    const td = el('td', 'num'), s = sides[sideKey], m = measure(s), t = targetTier();
    if (!m) {
      td.appendChild(document.createTextNode('Not measured'));
      td.appendChild(el('span', 'sub', s.state === 'empty' ? 'No photo' : 'Guides not placed'));
      return td;
    }
    const v = m[axis];
    const heavy = axis === 'lr' ? (m.l >= m.r ? 'wider on the left' : 'wider on the right') : (m.t >= m.b ? 'wider at the top' : 'wider at the bottom');
    td.appendChild(document.createTextNode(ratio(v)));
    td.appendChild(el('span', 'sub', heavy));
    const lim = t.tier[sideKey === 'front' ? 'f' : 'b'];
    if (lim == null) td.appendChild(pill('none', 'No limit published'));
    else td.appendChild(pill(within(v, lim, t.tier.strict) ? 'pass' : 'fail', (within(v, lim, t.tier.strict) ? 'Within ' : 'Outside ') + limText(lim, t.tier.strict)));
    return td;
  }

  function renderPanels() {
    const t = targetTier();
    $('limits').textContent = t.co.name + ' ' + t.tier.g + ': front ' + limText(t.tier.f, t.tier.strict) + ', back ' + (t.tier.b == null ? 'no figure published' : limText(t.tier.b)) + '.';

    const ro = $('readout'); ro.textContent = '';
    ['front', 'back'].forEach((k) => {
      const tr = el('tr'); const th = el('th', null, k === 'front' ? 'Front' : 'Back'); th.scope = 'row'; th.style.fontSize = '.9375rem'; th.style.color = 'inherit';
      tr.appendChild(th); tr.appendChild(readoutCell(k, 'lr')); tr.appendChild(readoutCell(k, 'tb')); ro.appendChild(tr);
    });

    const vl = $('verdicts'); vl.textContent = '';
    const frontMeasured = !!measure(sides.front);
    crit.forEach((co) => {
      const li = el('li'); li.appendChild(el('strong', null, co.name));
      const b = bestTier(co);
      if (!frontMeasured) li.appendChild(pill('none', 'Measure the front'));
      else if (b.idx < 0) li.appendChild(pill('fail', 'Below listed grades'));
      else li.appendChild(pill(b.partial ? 'warn' : 'pass', 'Up to ' + co.tiers[b.idx].g + (b.partial ? ', front only' : '')));
      vl.appendChild(li);
    });

    const cards = $('cards'); cards.textContent = '';
    crit.forEach((co) => {
      const card = el('div', 'panel crit-card'), head = el('div', 'head');
      head.appendChild(el('h3', null, co.name)); head.appendChild(pill(CONF[co.conf][1], CONF[co.conf][0]));
      card.appendChild(head); card.appendChild(el('p', 'cnote', co.note));
      const tb = el('table'), thead = el('thead'), hr = el('tr');
      ['Grade', 'Front', 'Back', 'Centring'].forEach((h) => hr.appendChild(el('th', null, h)));
      thead.appendChild(hr); tb.appendChild(thead);
      const body = el('tbody'), best = bestTier(co);
      co.tiers.forEach((tier, i) => {
        const e = evalTier(tier), tr = el('tr', i === best.idx ? 'best' : '');
        tr.appendChild(el('td', null, tier.g));
        tr.appendChild(el('td', 'num', limText(tier.f, tier.strict)));
        tr.appendChild(el('td', 'num', tier.b == null ? 'none' : limText(tier.b)));
        const td = el('td');
        if (e.status === 'nofront') td.appendChild(pill('none', 'Not measured'));
        else if (e.status === 'fail') td.appendChild(pill('fail', 'Fails'));
        else if (e.status === 'passFront') td.appendChild(pill('warn', 'Front passes'));
        else td.appendChild(pill('pass', 'Passes'));
        tr.appendChild(td); body.appendChild(tr);
      });
      tb.appendChild(body); card.appendChild(tb); cards.appendChild(card);
    });

    const s = cur(), bn = $('banner');
    if (s.state === 'photo' && !s.touched) { bn.hidden = false; bn.textContent = 'The guides are at their starting positions. Drag them onto your card to start measuring.'; }
    else if (s.state === 'empty') { bn.hidden = false; bn.textContent = 'No ' + side + ' photo yet. Results use whichever side you have measured.'; }
    else if (s.state === 'sample') { bn.hidden = false; bn.textContent = 'This is a sample card drawn by this page. Upload your own photo to measure a real card.'; }
    else bn.hidden = true;
  }

  function buildTarget() {
    const sel2 = $('target'); sel2.textContent = '';
    crit.forEach((co) => co.tiers.forEach((t, i) => {
      const o = el('option', null, co.name + ' ' + t.g); o.value = co.id + ':' + i; sel2.appendChild(o);
    }));
    sel2.value = 'psa:0';
  }
  $('target').addEventListener('change', () => { draw(); renderPanels(); });

  function buildEditor() {
    const box = $('edit'); box.textContent = '';
    crit.forEach((co) => {
      const fs = el('fieldset'); fs.appendChild(el('legend', null, co.name));
      co.tiers.forEach((t, i) => {
        const row = el('div', 'row'); row.appendChild(el('span', null, t.g));
        ['f', 'b'].forEach((key) => {
          const d = el('div'), lab = el('label', null, key === 'f' ? 'Front limit' : 'Back limit');
          const inp = el('input'); inp.type = 'number'; inp.min = '50'; inp.max = '100'; inp.step = '1';
          inp.id = 'c-' + co.id + '-' + i + '-' + key; lab.htmlFor = inp.id;
          inp.value = t[key] == null ? '' : t[key];
          if (key === 'b') inp.placeholder = 'none';
          inp.addEventListener('input', () => {
            const v = parseFloat(inp.value);
            if (key === 'f') { if (isNaN(v) || v < 50 || v > 100) return; t.f = v; }
            else t.b = (isNaN(v) || v < 50 || v > 100) ? null : v;
            saveCrit(); draw(); renderPanels();
          });
          d.appendChild(lab); d.appendChild(inp); row.appendChild(d);
        });
        fs.appendChild(row);
      });
      box.appendChild(fs);
    });
  }
  $('reset-crit').addEventListener('click', () => { crit = clone(DEFAULTS); saveCrit(); buildEditor(); draw(); renderPanels(); });

  window.addEventListener('resize', fit);
  const ro = window.ResizeObserver ? new ResizeObserver(() => fit()) : null;
  if (ro) ro.observe(well);

  buildTarget(); buildEditor(); syncSide(); fit(); renderPanels();

  return () => {
    window.removeEventListener('resize', fit);
    if (ro) ro.disconnect();
  };
}
