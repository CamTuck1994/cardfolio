// Builds compact price files from TCGCSV (a free copy of TCGplayer's catalogue; prices are in US dollars).
// Run daily by .github/workflows/prices.yml, which saves the result to the "data" branch (one commit, replaced each day,
// so the repository does not grow). Output: out/prices/<slug>.json
//   { updated, sub:[subtypeName,...], p:{ productId: [[subIndex, price], ...] } }
const fs = require('fs');
const path = require('path');
const WANT = require('./catalog-config');
const BASE = 'https://tcgcsv.com/tcgplayer';
const UA = 'CardfolioCatalogBuilder/1.0 (+https://github.com/CamTuck1994/cardfolio)';
const OUT = path.join(__dirname, '..', 'out', 'prices');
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
  const t0 = Date.now(); let requests = 0, failed = 0;
  const cats = (await get(BASE + '/categories')).results; requests++;
  for (const [slug, re] of WANT) {
    if (only && !only.includes(slug)) continue;
    const cat = cats.find((c) => re.test(c.name));
    if (!cat) { console.log('No category matched for', slug); failed++; continue; }
    const groups = (await get(`${BASE}/${cat.categoryId}/groups`)).results; requests++;
    const sub = [], p = {}; let n = 0;
    for (const g of groups) {
      await sleep(120);
      const rows = (await get(`${BASE}/${cat.categoryId}/${g.groupId}/prices`)).results; requests++;
      for (const r of rows) {
        const v = typeof r.marketPrice === 'number' && r.marketPrice > 0 ? r.marketPrice : (typeof r.midPrice === 'number' && r.midPrice > 0 ? r.midPrice : 0);
        if (!v) continue;
        let si = sub.indexOf(r.subTypeName); if (si < 0) si = sub.push(r.subTypeName) - 1;
        (p[r.productId] || (p[r.productId] = [])).push([si, Math.round(v * 100) / 100]); n++;
      }
    }
    const catalogFile = path.join(__dirname, '..', 'data', 'catalog', slug + '.json');
    const total = fs.existsSync(catalogFile) ? JSON.parse(fs.readFileSync(catalogFile, 'utf8')).items.length : 0;
    const priced = Object.keys(p).length;
    const problems = [];
    if (priced < 20) problems.push('only ' + priced + ' priced products');
    if (total && priced / total < 0.25) problems.push('only ' + priced + ' of ' + total + ' catalogue products have a price');
    if (problems.length) { console.log('REFUSING', slug + ':', problems.join('; ')); failed++; continue; }
    const file = path.join(OUT, slug + '.json');
    fs.writeFileSync(file, JSON.stringify({ updated: new Date().toISOString(), sub, p }));
    console.log(slug, 'products priced', priced, 'of', total, 'bytes', fs.statSync(file).size);
  }
  console.log('requests', requests, 'seconds', Math.round((Date.now() - t0) / 1000), 'failed', failed);
  if (failed) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
