const { test, expect, step } = require('./helpers');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

const JP = { category: 85, groups: ['SV2a: Pokemon Card 151'], items: [[1001, 0, 'Squirtle - 170/165', '170/165', 1], [1004, 0, 'Charizard ex - 201/165', '201/165', 1]] };
const EN = { category: 3, groups: ['SV: Scarlet & Violet 151'], items: [[2001, 0, '151 Elite Trainer Box', '', 1]] };
const PJP = { updated: 'x', sub: ['Normal', 'Holofoil'], p: { 1001: [[0, 10], [1, 25]], 1004: [[1, 100]] } };
const PEN = { updated: 'x', sub: ['Normal'], p: { 2001: [[0, 50]] } };

async function mock(page, { prices = true, fx = 0.8 } = {}) {
  await page.route('**/data/catalog/pokemon-japan.json', (r) => r.fulfill({ json: JP }));
  await page.route('**/data/catalog/pokemon.json', (r) => r.fulfill({ json: EN }));
  await page.route('**/tcgplayer-cdn.tcgplayer.com/**', (r) => r.fulfill({ body: PNG, contentType: 'image/png' }));
  await page.route('**/api.frankfurter.dev/**', (r) => (fx ? r.fulfill({ json: { rate: fx } }) : r.abort()));
  if (prices) {
    await page.route('**/raw.githubusercontent.com/**/prices/pokemon-japan.json', (r) => r.fulfill({ json: PJP, headers: { 'access-control-allow-origin': '*' } }));
    await page.route('**/raw.githubusercontent.com/**/prices/pokemon.json', (r) => r.fulfill({ json: PEN, headers: { 'access-control-allow-origin': '*' } }));
  }
}
async function importCsv(page, csv) {
  await page.goto('/#/portfolio');
  await page.getByRole('button', { name: 'Remove sample cards' }).first().click();
  await page.getByRole('button', { name: 'Import' }).first().click();
  await page.setInputFiles('#imp-file', { name: 'a.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByRole('button', { name: /^Import \d/ }).click();
}
const H = 'Product Name,Set,Card Number,Variance,Card Condition,Quantity,Average Cost Paid,Market Price\n';
const price = (page, name) => page.locator('.ctile', { hasText: name }).locator('.tprice .v').first();

test('a Japanese card gets today\'s TCGplayer price in pounds, using its own variant', async ({ page }) => {
  await step('Import a Japanese holofoil Squirtle. The holofoil price is 25 dollars');
  await mock(page);
  await importCsv(page, H + 'Squirtle (JP),Pokemon 151,170/165,Holofoil,Near Mint,1,5,1');
  await step('Check it shows £20.00');
  await expect(price(page, 'Squirtle')).toHaveText('£20.00');                 // $25 holofoil x 0.8, not the $10 normal price
});

test('the card detail says where the price came from', async ({ page }) => {
  await step('Import a Japanese Charizard ex. Check it shows £80.00');
  await mock(page);
  await importCsv(page, H + 'Charizard ex (JP),Pokemon 151,201/165,,Near Mint,1,5,1');
  await expect(price(page, 'Charizard')).toHaveText('£80.00');
  await step('Open the card. Check it says the price is from TCGplayer Holofoil');
  await page.locator('.ctile', { hasText: 'Charizard' }).click();
  await expect(page.getByRole('dialog')).toContainText('TCGplayer Holofoil');
});

test('a lower condition is adjusted, a sealed product is not', async ({ page }) => {
  await step('Import a Lightly Played card and a sealed Elite Trainer Box');
  await mock(page);
  await importCsv(page, H + 'Charizard ex (JP),Pokemon 151,201/165,,Lightly Played,1,5,1\n151 Elite Trainer Box,SV: 151,,,,1,5,1');
  await step('Check the card is adjusted to £68.00 and the sealed box stays at £40.00');
  await expect(price(page, 'Charizard')).toHaveText('£68.00');                 // 80 x 85%
  await expect(price(page, 'Elite Trainer Box')).toHaveText('£40.00');         // $50 x 0.8, no condition adjustment
});

test('if the price file cannot be loaded the entered price is kept and nothing breaks', async ({ page }) => {
  await step('Import a card worth £17 when the price file cannot be loaded');
  await mock(page, { prices: false });
  await importCsv(page, H + 'Squirtle (JP),Pokemon 151,170/165,,Near Mint,1,5,17');
  await step('Check it still shows £17.00');
  await expect(price(page, 'Squirtle')).toHaveText('£17.00');
});

test('if the exchange rate is down the entered price is kept', async ({ page }) => {
  await step('Import a card worth £17 when the exchange rate is down');
  await mock(page, { fx: 0 });
  await importCsv(page, H + 'Squirtle (JP),Pokemon 151,170/165,,Near Mint,1,5,17');
  await step('Check it still shows £17.00');
  await expect(price(page, 'Squirtle')).toHaveText('£17.00');
});

test('you can switch an item to your own price', async ({ page }) => {
  await step('Import a card and enter your own price of £12. Check the live price, £80.00, shows');
  await mock(page);
  await importCsv(page, H + 'Charizard ex (JP),Pokemon 151,201/165,,Near Mint,1,5,12');
  await expect(price(page, 'Charizard')).toHaveText('£80.00');
  await step('Open the card and press "Use my own price"');
  await page.locator('.ctile', { hasText: 'Charizard' }).click();
  await page.getByRole('button', { name: 'Use my own price' }).click();
  await step('Close the card. Check it shows £12.00');
  await page.keyboard.press('Escape');
  await expect(price(page, 'Charizard')).toHaveText('£12.00');
});

test('graded cards are never repriced from the catalogue', async ({ page }) => {
  await step('Import a graded PSA 10 card worth £900');
  await mock(page);
  await importCsv(page, 'Product Name,Set,Card Number,Grade,Quantity,Market Price\nCharizard ex (JP),Pokemon 151,201/165,PSA 10,1,900');
  await step('Check it still shows £900.00');
  await expect(price(page, 'Charizard')).toHaveText('£900.00');
});

test('the price file is downloaded once however many cards use it', async ({ page }) => {
  await step('Import 2 cards that use the same price file. Check the prices load');
  await mock(page);
  let n = 0;
  page.on('request', (r) => { if (/prices\/pokemon-japan\.json/.test(r.url())) n++; });
  await importCsv(page, H + 'Squirtle (JP),Pokemon 151,170/165,,Near Mint,1,5,1\nCharizard ex (JP),Pokemon 151,201/165,,Near Mint,1,5,1');
  await expect(price(page, 'Charizard')).toHaveText('£80.00');
  await step('Check the price file was downloaded only once');
  expect(n).toBe(1);
});

test('"Wrong card?" lets you pick the right product, which is remembered and priced', async ({ page }) => {
  await step('Import a Squirtle. Check it shows £20.00');
  await mock(page);
  await importCsv(page, H + 'Squirtle (JP),Pokemon 151,170/165,Holofoil,Near Mint,1,5,1');
  await expect(price(page, 'Squirtle')).toHaveText('£20.00');
  await step('Open the card, press "Wrong card?" and search for "charizard"');
  await page.locator('.ctile', { hasText: 'Squirtle' }).click();
  await page.getByRole('button', { name: 'Wrong card?' }).click();
  await page.locator('#fix-q').fill('charizard');
  await page.getByRole('button', { name: 'Search' }).click();
  await step('Choose Charizard ex. Check the card changes');
  await page.locator('.pick[data-id="1004"]').click();
  await expect(page.getByRole('dialog')).toContainText('Charizard ex');
  await expect(page.getByRole('dialog')).toContainText('Choose again');
  await step('Close the card. Check it shows the new price, £80.00, and the choice is saved');
  await page.keyboard.press('Escape');
  await expect(price(page, 'Charizard')).toHaveText('£80.00');
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('cardfolio.v1')).holdings.find((h) => h.tcgp === 1004));
  expect(st.pinned).toBe(true);
});

test('"Wrong card?" says so when nothing matches', async ({ page }) => {
  await step('Import a Squirtle, open it and press "Wrong card?"');
  await mock(page);
  await importCsv(page, H + 'Squirtle (JP),Pokemon 151,170/165,Holofoil,Near Mint,1,5,1');
  await page.locator('.ctile', { hasText: 'Squirtle' }).click();
  await page.getByRole('button', { name: 'Wrong card?' }).click();
  await step('Search for something that does not exist. Check it says "Nothing found"');
  await page.locator('#fix-q').fill('zzzzqqq');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByRole('dialog')).toContainText('Nothing found');
});
