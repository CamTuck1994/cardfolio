const { test, expect, step } = require('./helpers');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const CAT = { category: 85, groups: ['Set A', 'Set B'], items: [
  [1, 0, 'Alpha - 001/004', '001/004', 1], [2, 0, 'Beta - 002/004', '002/004', 1], [3, 0, 'Gamma - 003/004', '003/004', 1], [4, 0, 'Delta - 004/004', '004/004', 1],
  [5, 0, 'Set A Booster Box', '', 1], [6, 1, 'Other - 001/002', '001/002', 1], [7, 1, 'Other2 - 002/002', '002/002', 1]] };
const PR = { updated: 'x', sub: ['Normal'], p: { 1: [[0, 10]], 2: [[0, 20]], 3: [[0, 5]], 6: [[0, 1]] } };   // card 4 has no price
const hold = (id, tcgp, extra) => Object.assign({ id, sample: false, name: 'Card ' + tcgp, set: 'Set A', number: '1/4', kind: 'raw', condition: 'NM', qty: 1, paid: 1, market: 1, paidDaysAgo: 5, game: 'pokemon', lang: 'ja', tcgp, tcgpSlug: 'pokemon-japan', tcgpTried: true, imgTried: true, manual: true }, extra);

async function setup(page, holdings, { prices = true } = {}) {
  await page.route('**/data/catalog/pokemon-japan.json', (r) => r.fulfill({ json: CAT }));
  await page.route('**/tcgplayer-cdn.tcgplayer.com/**', (r) => r.fulfill({ body: PNG, contentType: 'image/png' }));
  await page.route('**/api.frankfurter.dev/**', (r) => r.fulfill({ json: { rate: 0.8 } }));
  if (prices) await page.route('**/raw.githubusercontent.com/**/prices/pokemon-japan.json', (r) => r.fulfill({ json: PR, headers: { 'access-control-allow-origin': '*' } }));
  await page.addInitScript((s) => localStorage.setItem('cardfolio.v1', s), JSON.stringify({ holdings }));
}

test('the sets page lists each set you own cards from, with progress', async ({ page }) => {
  await step('Own 2 cards from Set A and 1 from Set B, then open Sets');
  await setup(page, [hold('a', 1), hold('b', 2), hold('c', 6)]);
  await page.goto('/#/sets');
  await step('Check Set A says 2 of 4 cards (50%) and Set B says 1 of 2 cards (50%)');
  await expect(page.locator('[data-set="Set A"]')).toContainText('2 of 4 cards (50%)');
  await expect(page.locator('[data-set="Set B"]')).toContainText('1 of 2 cards (50%)');
});

test('a set shows what is missing and what it costs to finish', async ({ page }) => {
  await step('Own 2 of the 4 cards in Set A, then open Sets');
  await setup(page, [hold('a', 1), hold('b', 2)]);
  await page.goto('/#/sets');
  await step('Choose Set A. Check it shows 4 cards, with 2 marked as owned');
  await page.locator('[data-set="Set A"]').click();
  await expect(page.locator('#set-have')).toHaveText('2 / 4');
  await expect(page.locator('.setcard')).toHaveCount(4);                 // the booster box is not a card
  await expect(page.locator('.setcard.own')).toHaveCount(2);
  await step('Check finishing the set costs £4.00, and it says 1 missing card has no price');
  await expect(page.locator('#set-cost')).toHaveText('£4.00');           // card 3: $5 x 0.8; card 4 has no price
  await expect(page.getByText('Based on 1 of 2 missing cards that have a price.')).toBeVisible();
});

test('"Show missing only" hides what you already have', async ({ page }) => {
  await step('Own 2 of the 4 cards in Set A, then open that set');
  await setup(page, [hold('a', 1), hold('b', 2)]);
  await page.goto('/#/sets?slug=pokemon-japan&g=0');
  await step('Press "Show missing only". Check only the 2 missing cards show');
  await page.getByRole('button', { name: 'Show missing only' }).click();
  await expect(page.locator('.setcard')).toHaveCount(2);
  await expect(page.locator('.setcard.own')).toHaveCount(0);
});

test('two copies, graded copies and sealed products are counted correctly', async ({ page }) => {
  await step('Own 3 copies of one card, a graded copy of another and a sealed box, then open the set');
  await setup(page, [hold('a', 1, { qty: 3 }), hold('b', 2, { kind: 'graded', condition: undefined, company: 'PSA', grade: '10' }), hold('s', 5, { kind: 'sealed', condition: undefined })]);
  await page.goto('/#/sets?slug=pokemon-japan&g=0');
  await step('Check it counts 2 of 4 cards, and shows ×3 on the first');
  await expect(page.locator('#set-have')).toHaveText('2 / 4');
  await expect(page.locator('.setcard[data-id="1"]')).toContainText('×3');
});

test('if prices cannot be loaded the set still shows, and says so', async ({ page }) => {
  await step('Open a set when prices cannot be loaded');
  await setup(page, [hold('a', 1)], { prices: false });
  await page.goto('/#/sets?slug=pokemon-japan&g=0');
  await step('Check the cost says Unavailable and all 4 cards still show');
  await expect(page.locator('#set-cost')).toHaveText('Unavailable');
  await expect(page.locator('.setcard')).toHaveCount(4);
});

test('with no matched cards the page explains what to do', async ({ page }) => {
  await step('Own a card that is not matched to any set, then open Sets');
  await setup(page, [hold('a', undefined, { tcgp: undefined, tcgpSlug: undefined })]);
  await page.goto('/#/sets');
  await step('Check it says "No sets to show yet."');
  await expect(page.getByText('No sets to show yet.')).toBeVisible();
});

test('an unknown set does not crash the page', async ({ page }) => {
  await step('Open a set that does not exist. Check it says "Set not found."');
  await setup(page, []);
  await page.goto('/#/sets?slug=pokemon-japan&g=99');
  await expect(page.getByText('Set not found.')).toBeVisible();
});
