const { test, expect, step } = require('./helpers');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const CAT = { category: 85, groups: ['Set A'], items: [[1, 0, 'Alpha - 001/004', '001/004', 1], [2, 0, 'Beta - 002/004', '002/004', 1], [3, 0, 'Gamma - 003/004', '003/004', 1]] };
const PR = { updated: 'x', sub: ['Normal'], p: { 1: [[0, 10]], 2: [[0, 100]] } };       // $10 = £8, $100 = £80; card 3 has no price
const wish = (id, tcgp, target) => ({ id, name: 'Card ' + tcgp, set: 'Set A', number: '00' + tcgp, game: 'pokemon', tcgp, tcgpSlug: 'pokemon-japan', target, added: 1 });

async function setup(page, { holdings = [], wishlist = [], visit, prices = true } = {}) {
  await page.route('**/data/catalog/pokemon-japan.json', (r) => r.fulfill({ json: CAT }));
  await page.route('**/data/catalog/pokemon.json', (r) => r.fulfill({ json: { category: 3, groups: ['x'], items: [] } }));
  await page.route('**/tcgplayer-cdn.tcgplayer.com/**', (r) => r.fulfill({ body: PNG, contentType: 'image/png' }));
  await page.route('**/api.frankfurter.dev/**', (r) => r.fulfill({ json: { rate: 0.8 } }));
  if (prices) await page.route('**/raw.githubusercontent.com/**/prices/pokemon-japan.json', (r) => r.fulfill({ json: PR, headers: { 'access-control-allow-origin': '*' } }));
  await page.addInitScript((s) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('cardfolio.v1', s); sessionStorage.setItem('seeded', '1'); } }, JSON.stringify({ holdings, wishlist, visit }));
}
const row = (page, name) => page.locator('.wrow', { hasText: name });

test('an empty wishlist invites you to add a card', async ({ page }) => {
  await step('Open an empty wishlist. Check it invites you to add a card');
  await setup(page); await page.goto('/#/wishlist');
  await expect(page.getByText('Your wishlist is empty.')).toBeVisible();
});

test('you can search for a card, add it, and it is not added twice', async ({ page }) => {
  await step('Open the wishlist, search for "beta" and choose the card');
  await setup(page); await page.goto('/#/wishlist');
  await page.locator('#w-q').fill('beta'); await page.getByRole('button', { name: 'Search' }).click();
  await page.locator('.pick[data-id="2"]').click();
  await step('Check it is on the list');
  await expect(row(page, 'Beta')).toBeVisible();
  await step('Search for it and choose it again. Check it says it is already there, and is listed once');
  await page.locator('#w-q').fill('beta'); await page.getByRole('button', { name: 'Search' }).click();
  await page.locator('.pick[data-id="2"]').click();
  await expect(page.getByText('already on your wishlist')).toBeVisible();
  await expect(page.locator('.wrow')).toHaveCount(1);
});

test('the wishlist shows today\'s price and whether your target is reached', async ({ page }) => {
  await step('Open a wishlist of 3 cards: one under its target price, one over and one with no price');
  await setup(page, { wishlist: [wish('w1', 1, 9), wish('w2', 2, 50), wish('w3', 3, 5)] });
  await page.goto('/#/wishlist');
  await step('Check each card shows the right price and status');
  await expect(row(page, 'Card 1')).toContainText('£8.00');
  await expect(row(page, 'Card 1')).toContainText('At target');
  await expect(row(page, 'Card 2')).toContainText('£30.00 above');
  await expect(row(page, 'Card 3')).toContainText('No price');
  await step('Check it says 1 card is at or below its target, and that some prices could not be loaded');
  await expect(page.getByText('1 card is at or below your target price.')).toBeVisible();
  await expect(page.getByText('Some prices could not be loaded')).toBeVisible();
});

test('setting a target updates the status and is remembered', async ({ page }) => {
  await step('Open a wishlist with a card that has no target price. Check it says "No target"');
  await setup(page, { wishlist: [wish('w2', 2, null)] });
  await page.goto('/#/wishlist');
  await expect(row(page, 'Card 2')).toContainText('No target');
  await step('Set a target of £85. Check it says "At target"');
  await page.getByLabel('Target price for Card 2').fill('85'); await page.getByLabel('Target price for Card 2').press('Tab');
  await expect(row(page, 'Card 2')).toContainText('At target');
  await step('Reload the page. Check the target is remembered');
  await page.reload();
  await expect(page.getByLabel('Target price for Card 2')).toHaveValue('85');
});

test('removing a card takes it off the list', async ({ page }) => {
  await step('Open a wishlist with 1 card');
  await setup(page, { wishlist: [wish('w1', 1, 5)] });
  await page.goto('/#/wishlist');
  await step('Press Remove. Check the wishlist is empty');
  await page.getByRole('button', { name: 'Remove Card 1' }).click();
  await expect(page.getByText('Your wishlist is empty.')).toBeVisible();
});

test('if prices cannot be loaded the list still shows and nothing is called "reached"', async ({ page }) => {
  await step('Open the wishlist when prices cannot be loaded');
  await setup(page, { wishlist: [wish('w1', 1, 500)], prices: false });
  await page.goto('/#/wishlist');
  await step('Check the card still shows, with "No price", and is not called reached');
  await expect(row(page, 'Card 1')).toContainText('No price');
  await expect(page.getByText('at or below your target')).toHaveCount(0);
});

test('a missing card in Sets can be added to the wishlist', async ({ page }) => {
  await step('Open a set with a missing card');
  await setup(page, { holdings: [{ id: 'a', sample: false, name: 'Alpha', set: 'Set A', number: '1/4', kind: 'raw', condition: 'NM', qty: 1, paid: 1, market: 1, paidDaysAgo: 3, game: 'pokemon', lang: 'ja', tcgp: 1, tcgpSlug: 'pokemon-japan', tcgpTried: true, imgTried: true, manual: true }] });
  await page.goto('/#/sets?slug=pokemon-japan&g=0');
  await step('Press "Add to wishlist" on the missing card');
  await page.getByRole('button', { name: 'Add to wishlist: Beta - 002/004' }).click();
  await step('Open the wishlist. Check the card is there');
  await page.goto('/#/wishlist');
  await expect(row(page, 'Beta')).toBeVisible();
});

test('the dashboard raises an alert when a wishlist card reaches its target', async ({ page }) => {
  await step('Put a card on the wishlist that is now below its target price, then open the dashboard');
  await setup(page, { holdings: [{ id: 'a', sample: false, name: 'Alpha', set: 'Set A', number: '1/4', kind: 'raw', condition: 'NM', qty: 1, paid: 1, market: 50, paidDaysAgo: 3, game: 'pokemon', tcgpTried: true, imgTried: true, manual: true }], wishlist: [wish('w1', 1, 9)] });
  await page.goto('/#/dashboard');
  await step('Check a wishlist alert shows the card, its price and your target');
  await expect(page.getByText('Wishlist alert')).toBeVisible();
  await expect(page.getByText('Card 1 is £8.00 (your target £9.00)')).toBeVisible();
});

test('the dashboard says what changed since your last visit', async ({ page }) => {
  await step('Open the dashboard 2 days after the last visit, with a card that has gone up by £20');
  const day = 86400000, now = Date.now();
  const h = { id: 'a', sample: false, name: 'Alpha', set: 'Set A', number: '1/4', kind: 'raw', condition: 'NM', qty: 1, paid: 1, market: 100, paidDaysAgo: 30, game: 'pokemon', tcgpTried: true, imgTried: true, manual: true };
  await setup(page, { holdings: [h], visit: { base: { at: now - 2 * day, total: 80, items: { a: 80 } }, cur: { at: now - 3600000, total: 90, items: { a: 90 } } } });
  await page.goto('/#/dashboard');
  await step('Check it says what changed since your last visit: £20.00, 2 days ago');
  await expect(page.locator('.changes')).toContainText('Since your last visit');
  await expect(page.locator('.changes')).toContainText('£20.00');
  await expect(page.locator('.changes')).toContainText('2 days ago');
});

test('the first ever visit shows no "since your last visit" and records a baseline', async ({ page }) => {
  await step('Open the dashboard for the first time');
  const h = { id: 'a', sample: false, name: 'Alpha', set: 'Set A', number: '1/4', kind: 'raw', condition: 'NM', qty: 1, paid: 1, market: 100, paidDaysAgo: 30, game: 'pokemon', tcgpTried: true, imgTried: true, manual: true };
  await setup(page, { holdings: [h] });
  await page.goto('/#/dashboard');
  await expect(page.locator('.hero-figure')).toBeVisible();
  await step('Check "Since your last visit" is not shown, and today\'s value is saved for next time');
  await expect(page.locator('.changes')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cardfolio.v1')).visit.cur.total)).toBe(100);
});

test('after six hours away the old baseline is replaced, and reloads do not erase the comparison', async ({ page }) => {
  await step('Work out what changes between visits after 2 hours, 10 hours and a reload', { picture: false });
  await page.goto('/#/settings');
  const r = await page.evaluate(async () => {
    const m = await import('/js/changes.js'); const H = 3600000;
    const s = (at, total) => ({ at, total, items: { a: total } });
    const first = m.rollVisit(null, s(0, 100));
    const soon = m.rollVisit(first, s(2 * H, 110));            // two hours later: no new visit
    const later = m.rollVisit(soon, s(10 * H, 130));          // ten hours later: the last visit becomes the baseline
    const again = m.rollVisit(later, s(10 * H + 1000, 131));  // a reload straight afterwards keeps it
    const ch = m.changesSince(later.base, s(10 * H, 130), [{ id: 'a', qty: 1 }]);
    return { firstBase: first.base, soonBase: soon.base, laterBase: later.base.total, againBase: again.base.total, total: ch.total, frac: ch.frac };
  });
  await step('Check a new visit only counts after six hours, and a reload keeps the comparison', { picture: false });
  expect(r.firstBase).toBeNull(); expect(r.soonBase).toBeNull();
  expect(r.laterBase).toBe(100); expect(r.againBase).toBe(100);
  expect(r.total).toBe(30); expect(r.frac).toBeCloseTo(0.3);
});

test('no stray "null" text appears on the wishlist', async ({ page }) => {
  await step('Open a wishlist with 1 card. Check the word "null" does not appear');
  await setup(page, { wishlist: [wish('w1', 1, 500)] });
  await page.goto('/#/wishlist');
  await expect(row(page, 'Card 1')).toBeVisible();
  expect(await page.locator('#view').innerText()).not.toContain('null');
});
