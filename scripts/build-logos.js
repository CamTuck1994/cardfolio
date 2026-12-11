// Finds a logo for each set where a free source has one, and saves data/catalog/logos.json: { slug: { groupName: [url, mono] } }.
// Run by .github/workflows/catalog.yml after the catalogue is built. Sets without a match simply get a generated badge in the app.
const fs = require('fs');
const path = require('path');
const WANT = require('./catalog-config');
const match = require('./logo-match');
const UA = 'CardfolioCatalogBuilder/1.0 (+https://github.com/CamTuck1994/cardfolio)';
const OUT = path.join(__dirname, '..', 'data', 'catalog');
const get = async (url) => { const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } }); if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); };

(async () => {
  const cats = (await get('https://tcgcsv.com/tcgplayer/categories')).results;
  const out = fs.existsSync(path.join(OUT, 'logos.json')) ? JSON.parse(fs.readFileSync(path.join(OUT, 'logos.json'), 'utf8')) : {};
  const sources = {};
  const need = async (key, fn) => (sources[key] = sources[key] || (await fn().catch((e) => { console.log('Could not load', key, e.message); return null; })));
  for (const [slug, re] of WANT) {
    const rule = /^pokemon/.test(slug) ? 'pokemon' : slug === 'mtg' ? 'magic' : null;
    if (!rule) continue;
    const cat = cats.find((c) => re.test(c.name));
    if (!cat) continue;
    const groups = (await get(`https://tcgcsv.com/tcgplayer/${cat.categoryId}/groups`)).results;
    const src = rule === 'pokemon'
      ? await need('tcgdex-en', () => get('https://api.tcgdex.net/v2/en/sets'))        // TCGdex has no Japanese logos, so Japanese sets reuse the English release's logo when the names match exactly
      : await need('scryfall', async () => (await get('https://api.scryfall.com/sets')).data);
    if (!src) continue;                                      // keep the previous logos for this game
    console.log(slug + ': source has ' + src.length + ' sets, ' + src.filter((x) => x.logo || x.icon_svg_uri).length + ' with a logo; example ' + JSON.stringify(src[src.length - 1]).slice(0, 200) + '; example group ' + JSON.stringify(groups[0]).slice(0, 200));
    const found = {};
    for (const g of groups) { const m = match[rule](g, src, { codes: slug !== 'pokemon-japan' }); if (m) found[g.name] = [m.url, m.mono]; }
    console.log(slug + ': ' + Object.keys(found).length + ' of ' + groups.length + ' sets have a logo');
    if (Object.keys(found).length) out[slug] = found;
  }
  fs.writeFileSync(path.join(OUT, 'logos.json'), JSON.stringify(out));
})().catch((e) => { console.error(e); process.exit(1); });
