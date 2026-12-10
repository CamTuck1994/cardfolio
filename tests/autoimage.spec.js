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

test('tracker labels like "(Alternate Full Art)" are ignored when matching, and the set name matches loosely', async ({ page }) => {
  await page.route('**/api.tcgdex.net/**', (r) => {
    const u = decodeURIComponent(r.request().url());
    if (/\/cards\?.*name=eq:Lugia V/.test(u)) return r.fulfill({ json: [{ id: 'swsh12-186', localId: '186', name: 'Lugia V', image: 'https://assets.tcgdex.net/en/swsh/swsh12/186' }] });
    if (/\/cards\/swsh12-186/.test(u)) return r.fulfill({ json: { id: 'swsh12-186', localId: '186', name: 'Lugia V', set: { name: 'Silver Tempest', cardCount: { official: 195 } }, image: 'https://assets.tcgdex.net/en/swsh/swsh12/186' } });
    return r.fulfill({ json: [] });
  });
  await page.goto('/#/portfolio');
  await page.getByRole('button', { name: 'Remove sample cards' }).first().click();
  await page.getByRole('button', { name: 'Import' }).first().click();
  await page.setInputFiles('#imp-file', { name: 'a.csv', mimeType: 'text/csv', buffer: Buffer.from('Product Name,Set,Card Number,Quantity,Market Price\nLugia V (Alternate Full Art),Silver Tempest,186/195,1,700') });
  await page.getByRole('button', { name: /^Import 1 row/ }).click();
  await expect(page.locator('.ctile', { hasText: 'Lugia V' }).locator('img')).toBeVisible();
});

test('Japanese cards are not matched against English printings', async ({ page }) => {
  let hits = 0;
  await page.route('**/api.tcgdex.net/**', (r) => { hits++; return r.fulfill({ json: [] }); });
  await page.goto('/#/portfolio');
  await page.getByRole('button', { name: 'Remove sample cards' }).first().click();
  await page.waitForTimeout(500); hits = 0;
  await page.getByRole('button', { name: 'Import' }).first().click();
  await page.setInputFiles('#imp-file', { name: 'a.csv', mimeType: 'text/csv', buffer: Buffer.from('Product Name,Set,Card Number,Quantity,Market Price\nSquirtle (JP),Pokemon 151,170/165,1,50') });
  await page.getByRole('button', { name: /^Import 1 row/ }).click();
  await expect(page.locator('.ctile', { hasText: 'Squirtle' })).toBeVisible();
  await page.waitForTimeout(600);
  expect(hits).toBe(0);
});
