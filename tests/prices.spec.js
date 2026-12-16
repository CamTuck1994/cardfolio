const { test, expect, step } = require('./helpers');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const SEARCH = [{ id: 'base1-4', localId: '4', name: 'Charizard', image: 'https://assets.tcgdex.net/en/base/base1/4' }];
const card = (pricing) => ({ id: 'base1-4', localId: '4', name: 'Charizard', set: { name: 'Base Set', cardCount: { official: 102 } }, image: 'https://assets.tcgdex.net/en/base/base1/4', pricing });
const CM = { cardmarket: { unit: 'EUR', updated: '2026-12-10', trend: 100, avg30: 90, low: 80 } };

async function mock(page, pricing, fx = 0.85) {
  await page.route('**/api.tcgdex.net/**', (r) => (/\/cards\?/.test(r.request().url()) ? r.fulfill({ json: SEARCH }) : r.fulfill({ json: card(pricing) })));
  await page.route('**/assets.tcgdex.net/**', (r) => r.fulfill({ body: PNG, contentType: 'image/png' }));
  await page.route('**/api.frankfurter.dev/**', (r) => (fx ? r.fulfill({ json: { base: 'EUR', quote: 'GBP', rate: fx } }) : r.abort()));
}
async function addFromSearch(page, { condition, market = '' } = {}) {
  await page.goto('/#/portfolio');
  await page.getByRole('button', { name: 'Remove sample cards' }).first().click();
  await page.getByRole('button', { name: 'Add a card' }).first().click();
  await page.fill('#f-search', 'char');
  await page.locator('.result').first().click();
  if (condition) await page.selectOption('#f-cond', condition);
  await page.fill('#f-paid', '50');
  if (market) await page.fill('#f-market', market);
  await page.getByRole('button', { name: 'Add card', exact: true }).click();
}
const tilePrice = (page) => page.locator('.ctile .tprice .v').first();

test('a raw card from search gets a live price converted to pounds', async ({ page }) => {
  await step('Add a card from the search. Its market price is 100 euros');
  await mock(page, CM);
  await addFromSearch(page);
  await step('Check it shows £85.00');
  await expect(tilePrice(page)).toHaveText('£85.00');         // 100 EUR x 0.85
});

test('a lower condition is adjusted and labelled as an estimate', async ({ page }) => {
  await step('Add the same card in Lightly Played condition. Check it shows £72.25');
  await mock(page, CM);
  await addFromSearch(page, { condition: 'LP' });
  await expect(tilePrice(page)).toHaveText('£72.25');         // 85 x 85%
  await step('Open the card. Check it says the price is an estimate based on Cardmarket');
  await page.locator('.ctile').first().click();
  await expect(page.getByRole('dialog')).toContainText('Cardmarket trend');
  await expect(page.getByRole('dialog')).toContainText('estimate');
});

test('TCGplayer is used when Cardmarket has no price', async ({ page }) => {
  await step('Add a card that only has a TCGplayer price of 50 dollars');
  await mock(page, { tcgplayer: { unit: 'USD', holofoil: { marketPrice: 50 } } }, 0.75);
  await addFromSearch(page);
  await step('Check it shows £37.50');
  await expect(tilePrice(page)).toHaveText('£37.50');         // 50 USD x 0.75
});

test('you can switch a card to your own price and back', async ({ page }) => {
  await step('Add a card and enter your own price of £40. Check the live price, £85.00, shows');
  await mock(page, CM);
  await addFromSearch(page, { market: '40' });
  await expect(tilePrice(page)).toHaveText('£85.00');
  await step('Open the card and press "Use my own price". Check it says your own price is in use');
  await page.locator('.ctile').first().click();
  await page.getByRole('button', { name: 'Use my own price' }).click();
  await expect(page.getByRole('dialog')).toContainText('Using your own price');
  await step('Close the card. Check it now shows £40.00');
  await page.keyboard.press('Escape');
  await expect(tilePrice(page)).toHaveText('£40.00');
});

test('a card with no price data keeps the price you entered and says so', async ({ page }) => {
  await step('Add a card with no live price and enter £12. Check it shows £12.00');
  await mock(page, null);
  await addFromSearch(page, { market: '12' });
  await expect(tilePrice(page)).toHaveText('£12.00');
  await step('Open the card. Check it says no live price is available');
  await page.locator('.ctile').first().click();
  await expect(page.getByRole('dialog')).toContainText('No live price is available');
});

test('if the exchange-rate service is down, nothing breaks and the entered price is used', async ({ page }) => {
  await step('Add a card with the exchange-rate service down and enter £30. Check it shows £30.00');
  await mock(page, CM, 0);
  await addFromSearch(page, { market: '30' });
  await expect(tilePrice(page)).toHaveText('£30.00');
  await step('Open Settings and press "Refresh prices now". Check it says the service could not be reached');
  await page.goto('/#/settings');
  await page.getByRole('button', { name: 'Refresh prices now' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Last refresh' })).toContainText('Could not reach');
});

test('graded cards never use live prices', async ({ page }) => {
  await step('Open Portfolio, remove the sample cards and search for a card');
  await mock(page, CM);
  await page.goto('/#/portfolio');
  await page.getByRole('button', { name: 'Remove sample cards' }).first().click();
  await page.getByRole('button', { name: 'Add a card' }).first().click();
  await page.fill('#f-search', 'char');
  await page.locator('.result').first().click();
  await step('Add it as a graded card worth £300. Check it shows £300.00, not the live price');
  await page.selectOption('#f-kind', 'graded');
  await page.fill('#f-paid', '50'); await page.fill('#f-market', '300');
  await page.getByRole('button', { name: 'Add card', exact: true }).click();
  await expect(tilePrice(page)).toHaveText('£300.00');
});

test('sample cards keep their made-up prices', async ({ page }) => {
  await step('Open Portfolio. Check the sample Charizard ex keeps its £340.00 price');
  await mock(page, CM);
  await page.goto('/#/portfolio');
  await expect(page.locator('.ctile', { hasText: 'Charizard ex' }).locator('.tprice .v')).toHaveText('£340.00');
});

test('settings: condition adjustments can be edited and reset', async ({ page }) => {
  await step('Add a Lightly Played card. Check it shows £72.25');
  await mock(page, CM);
  await addFromSearch(page, { condition: 'LP' });
  await expect(tilePrice(page)).toHaveText('£72.25');
  await step('Open Settings and change the Lightly Played adjustment to 50%');
  await page.goto('/#/settings');
  await page.fill('#cf-LP', '50');
  await page.getByRole('button', { name: 'Save adjustments' }).click();
  await step('Open Portfolio. Check the card now shows £42.50');
  await page.goto('/#/portfolio');
  await expect(tilePrice(page)).toHaveText('£42.50');         // 85 x 50%
  await step('Open Settings and press "Back to starting figures"');
  await page.goto('/#/settings');
  await page.getByRole('button', { name: 'Back to starting figures' }).click();
  await step('Open Portfolio. Check the card shows £72.25 again');
  await page.goto('/#/portfolio');
  await expect(tilePrice(page)).toHaveText('£72.25');
});

test('settings: Refresh prices now reports what it did', async ({ page }) => {
  await step('Add a card with a live price. Check it shows £85.00');
  await mock(page, CM);
  await addFromSearch(page);
  await expect(tilePrice(page)).toHaveText('£85.00');
  await step('Open Settings and press "Refresh prices now". Check it says 1 card was updated');
  await page.goto('/#/settings');
  await page.getByRole('button', { name: 'Refresh prices now' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Last refresh' })).toContainText('1 card updated');
});
