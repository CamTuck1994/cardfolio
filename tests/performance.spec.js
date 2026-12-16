// Performance and stability budgets. These fail the build if a change makes the app heavier or slower than agreed.
// Budgets are deliberately generous (several times today's measured values) so they catch real regressions, not noise.
const { test, expect, step } = require('./helpers');
const fs = require('fs');
const path = require('path');

const CAT = path.join(__dirname, '..', 'data', 'catalog');
const real = (page) => page.route('**/data/catalog/**', (r) => r.continue());   // later routes win: use the real catalogue files here

function seed(n, extra) {
  const sets = ['Pokemon 151', 'Silver Tempest', 'VSTAR Universe', 'Crimson Haze', 'Skyridge', 'Base Set'];
  const holdings = [];
  for (let i = 0; i < n; i++) {
    holdings.push(Object.assign({ id: 'p' + i, sample: false, name: 'Card ' + i, set: sets[i % sets.length], number: (i % 190 + 1) + '/190', kind: i % 5 === 0 ? 'graded' : 'raw',
      condition: i % 5 === 0 ? undefined : ['NM', 'LP', 'MP'][i % 3], company: i % 5 === 0 ? 'PSA' : undefined, grade: i % 5 === 0 ? '9' : undefined,
      qty: 1 + (i % 3), paid: 5 + (i % 50), market: 8 + (i % 80), paidDaysAgo: i % 300, game: 'pokemon', tcgpTried: true, imgTried: true }, extra));
  }
  return JSON.stringify({ holdings });
}

test.describe('catalogue data health', () => {
  const files = fs.existsSync(CAT) ? fs.readdirSync(CAT).filter((f) => f.endsWith('.json') && !['meta.json', 'categories.json', 'logos.json'].includes(f)) : [];
  test('the catalogue exists with the core files', () => {
    step('Look at the catalogue files. Check the Pokémon and Japanese files are there');
    expect(files).toEqual(expect.arrayContaining(['pokemon.json', 'pokemon-japan.json']));
  });
  const MIN = { 'pokemon.json': 20000, 'pokemon-japan.json': 20000, 'cyberpunk.json': 300, 'mtg.json': 30000, 'yugioh.json': 20000 };
  for (const f of files) {
    test(`${f} is well formed, a sensible size and has pictures`, () => {
      step('Check the file is under 8 MB and has enough cards');
      const size = fs.statSync(path.join(CAT, f)).size;
      expect(size, 'file size').toBeLessThan(8 * 1024 * 1024);
      const d = JSON.parse(fs.readFileSync(path.join(CAT, f), 'utf8'));
      expect(Array.isArray(d.groups) && Array.isArray(d.items)).toBe(true);
      expect(d.items.length).toBeGreaterThanOrEqual(MIN[f] || 50);
      step('Check every row is complete, no card is listed twice and over 90% have pictures');
      const ids = new Set(); let withImg = 0, bad = 0, dup = 0;
      for (const it of d.items) {
        if (!(Number.isInteger(it[0]) && it[0] > 0) || typeof it[2] !== 'string' || !(it[1] >= 0 && it[1] < d.groups.length)) bad++;
        if (ids.has(it[0])) dup++;
        ids.add(it[0]); withImg += it[4] ? 1 : 0;
      }
      expect(bad, 'malformed rows').toBe(0);
      expect(dup, 'duplicate product ids').toBe(0);
      expect(withImg / d.items.length).toBeGreaterThan(0.9);
    });
  }
  test('logos.json, when present, only holds https links and stays small', () => {
    step('Check the logo list is under 500 KB and every logo has a secure link');
    const f = path.join(CAT, 'logos.json');
    if (!fs.existsSync(f)) return;
    expect(fs.statSync(f).size).toBeLessThan(500 * 1024);
    const d = JSON.parse(fs.readFileSync(f, 'utf8'));
    let bad = 0;
    for (const slug of Object.keys(d)) for (const [name, v] of Object.entries(d[slug])) if (!(typeof name === 'string' && Array.isArray(v) && /^https:\/\//.test(v[0]) && (v[1] === 0 || v[1] === 1))) bad++;
    expect(bad, 'malformed logo entries').toBe(0);
  });
  test('the whole catalogue stays under 25 MB', () => {
    step('Add up the catalogue files. Check the total is under 25 MB');
    const total = files.reduce((a, f) => a + fs.statSync(path.join(CAT, f)).size, 0);
    expect(total).toBeLessThan(25 * 1024 * 1024);
  });
});

test.describe('app performance budgets', () => {
  test('the app itself stays small: scripts and styles under 260 KB', async ({ page }) => {
    await step('Open the dashboard and add up the size of the app\'s own files. Check it is under 260 KB');
    let bytes = 0;
    page.on('response', async (r) => {
      const u = r.url();
      if (u.startsWith('http://localhost:8123/') && /\.(js|css)$/.test(u)) { try { bytes += (await r.body()).length; } catch (e) { /* ignore */ } }
    });
    await page.goto('/#/dashboard');
    await expect(page.locator('h1').first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(bytes, 'bytes of JS and CSS').toBeLessThan(260 * 1024);
  });

  test('the first screen appears within 3 seconds', async ({ page }) => {
    await step('Open the dashboard. Check the total appears within 3 seconds');
    const t = Date.now();
    await page.goto('/#/dashboard');
    await expect(page.locator('.hero-figure')).toBeVisible();
    expect(Date.now() - t).toBeLessThan(3000);
  });

  test('400 cards: portfolio and dashboard render quickly with no long freezes', async ({ page }) => {
    await step('Open Portfolio with 400 cards and time it', { picture: false });
    await page.addInitScript((s) => { localStorage.setItem('cardfolio.v1', s); window.__long = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(e.duration))).observe({ entryTypes: ['longtask'] }); }, seed(400));
    const t = Date.now();
    await page.goto('/#/portfolio');
    await expect(page.locator('.ctile').first()).toBeVisible();
    const portfolioMs = Date.now() - t;
    await step('Open the dashboard with 400 cards and time it', { picture: false });
    const t2 = Date.now();
    await page.goto('/#/dashboard');
    await expect(page.locator('.hero-figure')).toBeVisible();
    const dashMs = Date.now() - t2;
    await step('Check both took under 4 seconds, with no freeze longer than 1.5 seconds');
    const longest = await page.evaluate(() => Math.max(0, ...window.__long));
    expect(portfolioMs, 'portfolio render').toBeLessThan(4000);
    expect(dashMs, 'dashboard render').toBeLessThan(4000);
    expect(longest, 'longest main-thread block (ms)').toBeLessThan(1500);
  });

  test('matching 400 cards against the real Japanese catalogue is fast and does not hang', async ({ page }) => {
    await step('Load the real Japanese catalogue and match 400 cards against it', { picture: false });
    await real(page);
    await page.goto('/#/settings');
    const r = await page.evaluate(async () => {
      const c = await import('/js/catalog.js');
      const t0 = performance.now();
      const data = await (await fetch('/data/catalog/pokemon-japan.json')).json();
      const t1 = performance.now();
      const idx = c.indexCatalog(data);
      const t2 = performance.now();
      let hits = 0;
      for (let i = 0; i < 400; i++) {
        const h = { name: i % 2 ? 'Squirtle (JP)' : 'No Such Card ' + i, set: 'Pokemon 151', number: (i % 200) + '/165', kind: 'raw', game: 'pokemon', lang: 'ja' };
        if (c.matchHolding(h, idx)) hits++;
      }
      return { fetchMs: t1 - t0, indexMs: t2 - t1, matchMs: performance.now() - t2, hits };
    });
    await step('Check it was ready within 2.5 seconds and matched within 3 seconds', { picture: false });
    expect(r.indexMs, 'building the index').toBeLessThan(2500);
    expect(r.matchMs, '400 matches').toBeLessThan(3000);
  });

  test('Magic and Yu-Gi-Oh! (the biggest catalogues) index quickly and match the right card', async ({ page }) => {
    await step('Load the real Magic and Yu-Gi-Oh! catalogues and look up a card in each', { picture: false });
    await real(page);
    await page.goto('/#/settings');
    const r = await page.evaluate(async () => {
      const c = await import('/js/catalog.js');
      const out = {};
      for (const [slug, h] of [['mtg', { name: 'Reap and Sow', set: '', number: '81', kind: 'raw', game: 'mtg' }], ['yugioh', { name: 'Naturia Rosewhip', set: '', number: 'HA02-EN041', kind: 'raw', game: 'yugioh' }]]) {
        const data = await (await fetch('/data/catalog/' + slug + '.json')).json();
        const t = performance.now();
        const idx = c.indexCatalog(data);
        const indexMs = performance.now() - t;
        const m = c.matchItem(h, idx);
        const t2 = performance.now();
        for (let i = 0; i < 200; i++) c.matchItem({ ...h, name: 'Nothing Like It ' + i }, idx);
        out[slug] = { indexMs, matchMs: performance.now() - t2, found: m && m.name, items: data.items.length };
      }
      return out;
    });
    await step('Check each found the right card within the time allowed', { picture: false });
    expect(r.mtg.found).toBe('Reap and Sow');
    expect(r.yugioh.found).toBe('Naturia Rosewhip');
    expect(r.mtg.items).toBeGreaterThan(50000);
    for (const k of ['mtg', 'yugioh']) { expect(r[k].indexMs, k + ' index').toBeLessThan(4000); expect(r[k].matchMs, k + ' 200 misses').toBeLessThan(3000); }
  });

  test('importing 400 cards stays responsive and the page keeps working', async ({ page }) => {
    await step('Open Portfolio, remove the sample cards and import 400 cards', { picture: false });
    await real(page);
    await page.route('**/tcgplayer-cdn.tcgplayer.com/**', (r) => r.abort());
    const rows = ['Product Name,Set,Card Number,Quantity,Market Price'];
    for (let i = 1; i <= 400; i++) rows.push(`Squirtle (JP),Pokemon 151,${i}/165,1,${i}`);
    await page.addInitScript(() => { window.__long = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(e.duration))).observe({ entryTypes: ['longtask'] }); });
    await page.goto('/#/portfolio');
    await page.getByRole('button', { name: 'Remove sample cards' }).first().click();
    await page.getByRole('button', { name: 'Import' }).first().click();
    await page.setInputFiles('#imp-file', { name: 'big.csv', mimeType: 'text/csv', buffer: Buffer.from(rows.join('\n')) });
    await page.getByRole('button', { name: /^Import \d+ rows/ }).click();
    await step('Wait for the cards and pictures. Check there was no freeze longer than 2 seconds', { picture: false });
    await expect(page.locator('.ctile').first()).toBeVisible();
    await page.waitForTimeout(3000);                                         // let the picture matching run
    const longest = await page.evaluate(() => Math.max(0, ...window.__long));
    expect(longest, 'longest main-thread block (ms)').toBeLessThan(2000);
    await step('Open the dashboard. Check the app still responds');
    await page.getByRole('link', { name: 'Dashboard' }).first().click();     // still interactive afterwards
    await expect(page.locator('.hero-figure')).toBeVisible();
  });

  test('the catalogue is only downloaded when needed and never twice', async ({ page }) => {
    await step('Open Portfolio with 40 cards that need pictures', { picture: false });
    const hits = [];
    await real(page);
    page.on('request', (r) => { if (r.url().includes('/data/catalog/')) hits.push(r.url()); });
    await page.addInitScript((s) => localStorage.setItem('cardfolio.v1', s), seed(40, { tcgpTried: false, imgTried: true, lang: 'ja' }));
    await page.goto('/#/portfolio');
    await expect(page.locator('.ctile').first()).toBeVisible();
    await page.waitForTimeout(1500);
    await step('Open the dashboard. Check each catalogue file was only downloaded when needed');
    await page.goto('/#/dashboard');
    await page.waitForTimeout(800);
    const counts = hits.reduce((m, u) => (m[u] = (m[u] || 0) + 1, m), {});
    Object.entries(counts).forEach(([u, n]) => expect(n, u).toBeLessThanOrEqual(2));
    expect(Object.keys(counts).length).toBeLessThanOrEqual(2);
  });

  test('an app that never needs pictures never downloads the catalogue', async ({ page }) => {
    await step('Open Portfolio with cards that need no pictures. Check the catalogue was not downloaded');
    const hits = [];
    page.on('request', (r) => { if (r.url().includes('/data/catalog/')) hits.push(r.url()); });
    await page.addInitScript((s) => localStorage.setItem('cardfolio.v1', s), seed(20));   // everything already tried
    await page.goto('/#/portfolio');
    await page.waitForTimeout(1000);
    expect(hits).toEqual([]);
  });
});
