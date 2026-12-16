// Finds things a person would spot by looking: text that is cut off, overlapping or off the screen.
// Give it a page. It returns a list of problems in plain English, and an empty list when all is well.
module.exports = page => page.evaluate(() => {
  const problems = new Set(), texts = [];
  const seen = el => { const s = getComputedStyle(el); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; };
  const words = t => `"${t.trim().replace(/\s+/g, ' ').slice(0, 50)}"`;
  const solid = e => { const c = getComputedStyle(e), m = c.backgroundColor.match(/[\d.]+/g) || []; return /^(IMG|CANVAS|VIDEO)$/.test(e.tagName) || c.backgroundImage !== 'none' || (m.length >= 3 && (m.length < 4 || +m[3] > 0.6)); };
  const onShow = (el, x, y) => { for (const e of document.elementsFromPoint(x, y)) { if (e === el || el.contains(e)) return true; if (!e.contains(el) && solid(e)) return false; } return false; };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode, el = node.parentElement;
    if (!node.data.trim() || !el.checkVisibility() || !seen(el) || el.closest('script,style')) continue;
    const range = document.createRange(); range.selectNodeContents(node);
    for (const r of range.getClientRects()) {
      if (r.width < 1 || r.height < 1) continue;
      const size = parseFloat(getComputedStyle(el).fontSize), mid = (r.top + r.bottom) / 2;
      // The part of the line the letters fill, without the empty space above and below.
      const ink = { left: r.left, right: r.right, top: mid - size * 0.36, bottom: mid + size * 0.36 };
      // Meant for screen readers only: shrunk to a dot, or parked off the screen until it is needed.
      if (ink.right < 0 || ink.bottom + scrollY < 0) continue;
      let scrolls = null, hidden = false; // scrolls: the nearest area that scrolls, if any
      for (let box = el; box && box !== document.body; box = box.parentElement) {
        const s = getComputedStyle(box), b = box.getBoundingClientRect();
        if (b.width <= 2 || b.height <= 2 || /^inset\((50|100)%/.test(s.clipPath)) { hidden = true; break; }
        if (/auto|scroll/.test(s.overflowX + s.overflowY)) { scrolls = box; if (ink.bottom < b.top || ink.top > b.bottom || ink.right < b.left || ink.left > b.right) hidden = true; break; }
        if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
        if (s.textOverflow === 'ellipsis' || (s.webkitLineClamp && s.webkitLineClamp !== 'none')) { // shortened with "…" on purpose
          if (ink.top > b.bottom - 2) { hidden = true; break; }
          ink.right = Math.min(ink.right, b.right); ink.left = Math.max(ink.left, b.left); ink.bottom = Math.min(ink.bottom, b.bottom); continue;
        }
        if (ink.top < b.top - 1 || ink.bottom > b.bottom + 1 || ink.left < b.left - 1 || ink.right > b.right + 1) problems.add(`${words(node.data)} is cut off`);
      }
      if (hidden) continue;
      // The nearest box a person can see around the text: one with a border or its own background.
      let box = null;
      for (let e = el; e && e !== document.body && !box; e = e.parentElement) { const c = getComputedStyle(e), m = c.backgroundColor.match(/[\d.]+/g) || []; if (c.display !== 'inline' && ((parseFloat(c.borderLeftWidth) > 0 && parseFloat(c.borderRightWidth) > 0) || (m.length >= 3 && (m.length < 4 || +m[3] > 0.1)))) box = e; }
      // Text part-way out of a scrolling area is fine: you can scroll to it.
      if (box && !(scrolls && box.contains(scrolls))) { const b = box.getBoundingClientRect(); if (ink.left < b.left - 1 || ink.right > b.right + 1 || (!scrolls && (ink.top < b.top - 1 || ink.bottom > b.bottom + 1))) problems.add(`${words(node.data)} spills out of its box`); }
      if (!scrolls && (ink.left < -1 || ink.right > innerWidth + 1)) problems.add(`${words(node.data)} runs off the side of the screen`);
      texts.push({ el, node, ink });
    }
  }
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const a = texts[i], b = texts[j];
    if (a.node === b.node) continue;
    const w = Math.min(a.ink.right, b.ink.right) - Math.max(a.ink.left, b.ink.left), h = Math.min(a.ink.bottom, b.ink.bottom) - Math.max(a.ink.top, b.ink.top);
    // Two separate items on one line with no gap, such as a name running straight into its description.
    if (h > 2 && w <= 2 && w > -2) {
      let row = a.el; while (!row.contains(b.el)) row = row.parentElement;
      if (row !== a.el && row !== b.el && /flex|grid/.test(getComputedStyle(row).display) && onShow(a.el, (a.ink.left + a.ink.right) / 2, (a.ink.top + a.ink.bottom) / 2) && onShow(b.el, (b.ink.left + b.ink.right) / 2, (b.ink.top + b.ink.bottom) / 2)) problems.add(`${words(a.node.data)} runs into ${words(b.node.data)}`);
    }
    if (w <= 2 || h <= 2) continue;
    // Only count it when both are really on show, not when one is behind a pop-up or another sheet.
    const x = Math.max(a.ink.left, b.ink.left) + w / 2, y = Math.max(a.ink.top, b.ink.top) + h / 2;
    if (!onShow(a.el, x, y) || !onShow(b.el, x, y)) continue;
    problems.add(`${words(a.node.data)} overlaps ${words(b.node.data)}`);
  }
  // Panels that stick out past the edge, even when their text does not.
  for (const e of document.querySelectorAll('body *')) {
    const b = e.getBoundingClientRect(), c = getComputedStyle(e);
    if (b.width > 20 && b.height > 20 && b.left < innerWidth - 20 && b.right > innerWidth + 0.9 && parseFloat(c.borderRightWidth) > 0 && e.checkVisibility()) {
      let clipped = false; for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') clipped = true;
      if (!clipped) problems.add(`The box starting ${words(e.innerText || e.className || e.tagName)} runs off the right side of the screen`);
    }
  }
  // A window that has to be scrolled sideways is too wide, whatever is inside it.
  for (const e of document.querySelectorAll('dialog[open],[role=dialog]')) if (e.checkVisibility() && e.clientWidth && e.scrollWidth > e.clientWidth + 1) problems.add(`The window ${words(e.innerText)} is too wide, so its right side is cut off`);
  return [...problems];
});
