// Builds a compact card/product catalogue (names, numbers, image ids) from TCGCSV, a free copy of TCGplayer's catalogue.
// Run by .github/workflows/catalog.yml once a week. TCGCSV asks to be used server-side, rarely, with a clear User-Agent.
// Output: data/catalog/<slug>.json  { category, groups:[name,...], items:[[productId, groupIndex, name, number, hasImage]] }
// Safety: a slug is only written if it passes sanity checks (enough items, mostly with images, not much smaller than before).
const fs = require('fs');
const path = require('path');
const BASE = 'https://tcgcsv.com/tcgplayer';
const UA = 'CardfolioCatalogBuilder/1.0 (+https://github.com/CamTuck1994/cardfolio)';
const OUT = path.join(__dirname, '..', 'data', 'catalog');
const WANT = [
  ['pokemon', /^pokemon$/i], ['pokemon-japan', /^pokemon japan$/i], ['cyberpunk', /cyberpunk/i], ['lorcana', /lorcana/i],
  ['onepiece', /^one piece card game$/i], ['fab', /flesh (and|&) blood/i], ['dbs-fusion', /dragon ball super.*fusion/i], ['dbs-ccg', /^dragon ball super ccg$/i]
];
const only = process.env.ONLY ? process.env.ONLY.split(',').map((s) => s.trim()).filter(Boolean) : null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA } });
      if (r.ok) return r.json();
      if (r.status === 404) return { results: [] };
      throw new Error('HTTP ' + r.status);
    } catch (e) { if (i === 3) throw new Error(url + ' ' + e.message); await sleep(1500 * (i + 1)); }
  }
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const t0 = Date.now(); let requests = 0;
  const metaPath = path.join(OUT, 'meta.json');
  const meta = fs.existsSync(metaPath) ? JSON.parse(fs.readFileSync(metaPath, 'utf8')) : {};
  const cats = (await get(BASE + '/categories')).results; requests++;
  fs.writeFileSync(path.join(OUT, 'categories.json'), JSON.stringify(cats.map((c) => [c.categoryId, c.name])));
  const built = {}; let failed = 0;
  for (const [slug, re] of WANT) {
    if (only && !only.includes(slug)) continue;
    const cat = cats.find((c) => re.test(c.name));
    if (!cat) { console.log('No category matched for', slug); failed++; continue; }
    const groups = (await get(`${BASE}/${cat.categoryId}/groups`)).results.slice().sort((a, b) => a.groupId - b.groupId); requests++;
    const names = [], items = []; let withImg = 0;
    for (const g of groups) {
      await sleep(120);
      const prods = (await get(`${BASE}/${cat.categoryId}/${g.groupId}/products`)).results.slice().sort((a, b) => a.productId - b.productId); requests++;
      const gi = names.push(g.name) - 1;
      for (const p of prods) {
        const num = ((p.extendedData || []).find((e) => e.name === 'Number') || {}).value || '';
        const has = /\/product\/\d+_/.test(p.imageUrl || '') ? 1 : 0;
        withImg += has;
        items.push([p.productId, gi, p.name, num, has]);
      }
    }
    const file = path.join(OUT, slug + '.json');
    const prev = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).items.length : 0;
    const problems = [];
    if (items.length < 50) problems.push('only ' + items.length + ' items');
    if (items.length && withImg / items.length < 0.5) problems.push('fewer than half have images');
    if (prev && items.length < prev * 0.9) problems.push('shrank from ' + prev + ' to ' + items.length);
    if (problems.length) { console.log('REFUSING to write', slug + ':', problems.join('; ')); failed++; continue; }
    fs.writeFileSync(file, JSON.stringify({ category: cat.categoryId, groups: names, items }));
    built[slug] = { category: cat.categoryId, name: cat.name, groups: names.length, items: items.length, withImage: withImg, bytes: fs.statSync(file).size };
    console.log(slug, JSON.stringify(built[slug]));
  }
  fs.writeFileSync(metaPath, JSON.stringify({ built: Object.assign(meta.built || {}, built) }, null, 1));
  console.log('requests', requests, 'seconds', Math.round((Date.now() - t0) / 1000), 'failed', failed);
  if (failed) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
