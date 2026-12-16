const { test, expect, step } = require('./helpers');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

const JP = { category: 85, groups: ['SV2a: Pokemon Card 151', 'S-P: Sword & Shield Promos'], items: [
  [1001, 0, 'Squirtle - 170/165', '170/165', 1], [1002, 0, 'Squirtle - 170/165 (Poke Ball Pattern)', '170/165', 1], [1003, 1, 'Lugia V - 322/S-P', '322/S-P', 1] ] };
const EN = { category: 3, groups: ['SV: Scarlet & Violet 151'], items: [[2001, 0, '151 Pokemon Center Elite Trainer Box (Exclusive)', '', 1]] };

async function mock(page) {
  await page.route('**/data/catalog/pokemon-japan.json', (r) => r.fulfill({ json: JP }));
  await page.route('**/data/catalog/pokemon.json', (r) => r.fulfill({ json: EN }));
  await page.route('**/tcgplayer-cdn.tcgplayer.com/**', (r) => r.fulfill({ body: PNG, contentType: 'image/png' }));
}
async function importCsv(page, csv) {
  await page.goto('/#/portfolio');
  await page.getByRole('button', { name: 'Remove sample cards' }).first().click();
  await page.getByRole('button', { name: 'Import' }).first().click();
  await page.setInputFiles('#imp-file', { name: 'a.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByRole('button', { name: /^Import \d/ }).click();
}

test('Japanese cards and sealed products get pictures from the catalogue', async ({ page }) => {
  await step('Import a Japanese Squirtle and a sealed Elite Trainer Box');
  await mock(page);
  await importCsv(page, 'Product Name,Set,Card Number,Quantity,Market Price\nSquirtle (JP),Pokemon 151,170/165,1,50\n151 Pokemon Center Elite Trainer Box (Exclusive),SV: 151,,1,800');
  await step('Check both have pictures, and Squirtle has the plain version\'s');
  await expect(page.locator('.ctile', { hasText: 'Squirtle' }).locator('img')).toBeVisible();
  await expect(page.locator('.ctile', { hasText: 'Elite Trainer Box' }).locator('img')).toBeVisible();
  const src = await page.locator('.ctile', { hasText: 'Squirtle' }).locator('img').getAttribute('src');
  expect(src).toContain('/product/1001_');                         // the plain card, not the Poke Ball Pattern copy
});

test('a card with a different number is never given another card\'s picture', async ({ page }) => {
  await step('Import a Squirtle whose number is not in the catalogue');
  await mock(page);
  await importCsv(page, 'Product Name,Set,Card Number,Quantity,Market Price\nSquirtle (JP),Pokemon 151,199/165,1,50');
  await step('Check it keeps its placeholder instead of another card\'s picture');
  await expect(page.locator('.ctile', { hasText: 'Squirtle' })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.locator('.ctile img')).toHaveCount(0);
});

test('a differently named tracker card is matched by exact number and set', async ({ page }) => {
  await step('Import "Lugia (JP)", which the catalogue calls "Lugia V"');
  await mock(page);
  await importCsv(page, 'Product Name,Set,Card Number,Quantity,Market Price\nLugia (JP),Sword & Shield Promos (JP),322/S-P,1,126');
  await step('Check it finds the picture from the card\'s number and set');
  await expect(page.locator('.ctile', { hasText: 'Lugia' }).locator('img')).toBeVisible();
});

test('if the catalogue cannot be loaded the app still works with placeholders', async ({ page }) => {
  await step('Import a Squirtle when the catalogue cannot be loaded');
  await importCsv(page, 'Product Name,Set,Card Number,Quantity,Market Price\nSquirtle (JP),Pokemon 151,170/165,1,50');
  await step('Check the card shows, with a placeholder');
  await expect(page.locator('.ctile', { hasText: 'Squirtle' })).toBeVisible();
  await expect(page.locator('.ctile img')).toHaveCount(0);
});

test('a broken picture link falls back to the placeholder instead of a broken image', async ({ page }) => {
  await step('Import a Squirtle when its picture link is broken');
  await mock(page);
  await page.route('**/tcgplayer-cdn.tcgplayer.com/**', (r) => r.abort());
  await importCsv(page, 'Product Name,Set,Card Number,Quantity,Market Price\nSquirtle (JP),Pokemon 151,170/165,1,50');
  await step('Check it shows a placeholder, not a broken picture');
  await expect(page.locator('.ctile', { hasText: 'Squirtle' }).locator('svg').first()).toBeVisible();
  await expect(page.locator('.ctile img')).toHaveCount(0);
});
