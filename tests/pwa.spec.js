// Installable and offline: the manifest, the icons, the service worker's file list, and a real offline reload.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

test('the manifest is valid and its icons exist', async ({ request }) => {
  const m = await (await request.get('/manifest.webmanifest')).json();
  expect(m.name).toBe('Cardfolio'); expect(m.display).toBe('standalone');
  expect(m.icons.some((i) => i.sizes === '512x512' && !i.purpose)).toBe(true);
  expect(m.icons.some((i) => i.purpose === 'maskable')).toBe(true);
  for (const i of m.icons) expect((await request.get('/' + i.src)).status(), i.src).toBe(200);
  expect((await request.get(m.start_url.split('#')[0].replace(/^\.\//, '/'))).status()).toBe(200);
});

test('the service worker lists every app file, so a new file cannot be forgotten', async () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const list = JSON.parse(sw.match(/const PRECACHE = (\[[\s\S]*?\]);/)[1]);
  const walk = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]));
  const missing = walk('js').filter((f) => f.endsWith('.js') && !list.includes(f));
  expect(missing, 'files missing from sw.js PRECACHE').toEqual([]);
  for (const f of list) if (f !== './') expect(fs.existsSync(path.join(ROOT, f)), f).toBe(true);
});

test('the page links the manifest, icon and theme colour', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', 'manifest.webmanifest');
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  await expect(page.locator('meta[name="theme-color"]')).toHaveCount(1);
});

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' });
  test('after one visit the app opens with no connection and still shows your cards', async ({ page, context }) => {
    await page.addInitScript(() => { if (!localStorage.getItem('cardfolio.v1')) localStorage.setItem('cardfolio.v1', JSON.stringify({ holdings: [{ id: 'o1', sample: false, name: 'Offline Pikachu', set: 'Base', number: '58/102', kind: 'raw', condition: 'NM', qty: 1, paid: 5, market: 12, paidDaysAgo: 5, game: 'pokemon', tcgpTried: true, imgTried: true, manual: true }] })); });
    await page.goto('/#/portfolio');
    await expect(page.locator('.ctile', { hasText: 'Offline Pikachu' })).toBeVisible();
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await expect.poll(() => page.evaluate(async () => (await caches.keys()).length)).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(async () => { const c = await caches.open('cardfolio-shell-v1'); return (await c.keys()).length; })).toBeGreaterThan(20);
    await page.reload();                                                       // now the page is controlled by the service worker
    await page.evaluate(() => navigator.serviceWorker.controller && true);
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('.ctile', { hasText: 'Offline Pikachu' })).toBeVisible();
    await page.goto('/#/sets');
    await expect(page.getByRole('heading', { name: /Sets/ })).toBeVisible();
    await context.setOffline(false);
  });
});

test('settings explains how to install, including the iPhone steps', async ({ page }) => {
  await page.goto('/#/settings');
  await expect(page.locator('#install-row')).toContainText('Add to Home Screen');
});
