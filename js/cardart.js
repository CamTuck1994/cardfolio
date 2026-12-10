// Placeholder card art, drawn from a seed. These are original abstract designs,
// not real card images. Real card images arrive with the card database step.
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
let counter = 0;

export function cardArt(seed) {
  const h = hash(String(seed));
  const hue1 = h % 360;
  const hue2 = (hue1 + 40 + ((h >> 8) % 90)) % 360;
  const hue3 = (hue2 + 120) % 360;
  const id = 'ca' + (counter++);
  const sunX = 60 + ((h >> 4) % 130);
  const sunY = 80 + ((h >> 12) % 60);
  const ridge1 = 210 + ((h >> 6) % 50);
  const ridge2 = 250 + ((h >> 10) % 40);
  const svg = [
    '<svg viewBox="0 0 250 350" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">',
    '<defs>',
    `<linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue1} 72% 62%)"/><stop offset="1" stop-color="hsl(${hue2} 70% 48%)"/></linearGradient>`,
    `<linearGradient id="${id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${hue3} 80% 82%)"/><stop offset="1" stop-color="hsl(${hue2} 60% 92%)"/></linearGradient>`,
    '</defs>',
    `<rect width="250" height="350" fill="url(#${id}b)"/>`,
    '<rect x="14" y="14" width="222" height="322" rx="10" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="2"/>',
    `<rect x="26" y="34" width="198" height="220" rx="4" fill="url(#${id}a)"/>`,
    `<circle cx="${sunX}" cy="${sunY}" r="26" fill="hsl(${(hue1 + 20) % 360} 90% 70%)"/>`,
    `<path d="M26 254 L26 ${ridge1} L90 ${ridge1 - 46} L140 ${ridge1 - 6} L190 ${ridge1 - 40} L224 ${ridge1 - 8} L224 254 Z" fill="hsl(${hue2} 45% 36%)"/>`,
    `<path d="M26 254 L26 ${ridge2} L80 ${ridge2 - 24} L150 ${ridge2 + 4} L224 ${ridge2 - 22} L224 254 Z" fill="hsl(${hue1} 40% 24%)"/>`,
    '<rect x="26" y="268" width="198" height="10" rx="5" fill="rgba(255,255,255,.7)"/>',
    '<rect x="26" y="288" width="130" height="8" rx="4" fill="rgba(255,255,255,.45)"/>',
    '<rect x="26" y="304" width="90" height="8" rx="4" fill="rgba(255,255,255,.35)"/>',
    '</svg>'
  ].join('');
  const wrap = document.createElement('span');
  wrap.style.display = 'contents';
  wrap.innerHTML = svg; // numbers and hashes only, never user text
  return wrap;
}
