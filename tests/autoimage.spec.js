const { test, expect } = require('./helpers');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
test.beforeEach(async ({ page }) => {
  await page.route('**/assets.tcgdex.net/**', (r) => r.fulfill({ body: PNG, contentType: 'image/png' }));
});


test('a sample card gets its real image when the database has a matching printing', async ({ page }) => {
  await page.route('**/api.tcgdex.net/**', (r) => {
    const u = decodeURIComponent(r.request().url());
    if (/\/cards\?.*name=eq:Charizard ex/.test(u)) return r.fulfill({ json: [{ id: 'sv03.5-199', localId: '199', name: 'Charizard ex', image: 'https://assets.tcgdex.net/en/sv/sv03.5/199' }] });
    if (/\/cards\/sv03\.5-199/.test(u)) return r.fulfill({ json: { id: 'sv03.5-199', localId: '199', name: 'Charizard ex', set: { name: '151', cardCount: { official: 165 } }, image: 'https://assets.tcgdex.net/en/sv/sv03.5/199' } });
    return r.fulfill({ json: [] });
  });
  await page.goto('/#/portfolio');
  await expect(page.locator('.ctile', { hasText: 'Charizard ex' }).locator('img')).toBeVisible();
  await expect(page.locator('.ctile img')).toHaveCount(1);   // other cards had no match: they keep placeholder art
});

test('a printing from a different set is rejected, not guessed', async ({ page }) => {
  await page.route('**/api.tcgdex.net/**', (r) => {
    const u = decodeURIComponent(r.request().url());
    if (/\/cards\?.*name=eq:Charizard ex/.test(u)) return r.fulfill({ json: [{ id: 'xx-199', localId: '199', name: 'Charizard ex', image: 'https://assets.tcgdex.net/en/xx/xx/199' }] });
    if (/\/cards\/xx-199/.test(u)) return r.fulfill({ json: { id: 'xx-199', localId: '199', name: 'Charizard ex', set: { name: 'Some Other Set', cardCount: { official: 999 } }, image: 'https://assets.tcgdex.net/en/xx/xx/199' } });
    return r.fulfill({ json: [] });
  });
  await page.goto('/#/portfolio');
  await expect(page.locator('.ctile').first()).toBeVisible();
  await page.waitForTimeout(800);
  await expect(page.locator('.ctile img')).toHaveCount(0);
});
