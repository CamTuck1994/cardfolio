const { test, expect, step } = require('./helpers');

const tiles = (page) => page.locator('.ctile');

async function addCard(page, { name, paid, market, kind }) {
  await page.getByRole('button', { name: 'Add a card' }).click();
  await page.fill('#f-name', name);
  if (kind) await page.selectOption('#f-kind', kind).catch(() => {});
  await page.fill('#f-paid', paid);
  await page.fill('#f-market', market);
  await page.getByRole('button', { name: 'Add card', exact: true }).click();
}

test.beforeEach(async ({ page }) => { await page.goto('/#/portfolio'); });

test('starts with the ten sample cards', async ({ page }) => {
  await step('Open Portfolio. Check it starts with 10 sample cards');
  await expect(tiles(page)).toHaveCount(10);
});

test('raw and graded cards are separated', async ({ page }) => {
  await step('Open Portfolio. Check there are separate Raw cards and Graded cards sections');
  await expect(page.getByRole('heading', { name: 'Raw cards' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Graded cards' })).toBeVisible();
  await step('Choose Graded. Check 5 cards show, with a PSA graded section');
  await page.getByRole('button', { name: 'Graded', exact: true }).click();
  await expect(tiles(page)).toHaveCount(5);
  await expect(page.getByRole('heading', { name: 'PSA graded' })).toBeVisible();
  await step('Choose Raw. Check 5 cards show, with a Near mint section');
  await page.getByRole('button', { name: 'Raw', exact: true }).click();
  await expect(tiles(page)).toHaveCount(5);
  await expect(page.getByRole('heading', { name: 'Near mint' })).toBeVisible();
});

test('sorting by name puts cards in alphabetical order', async ({ page }) => {
  await step('Open Portfolio and sort by name');
  await page.selectOption('#sort', 'name');
  await step('Check the names run A to Z within each section');
  // Within each section (raw, graded) names run A to Z.
  const sections = await page.locator('.group').evaluateAll((gs) => gs.map((g) => [...g.querySelectorAll('.tname')].map((n) => n.textContent)));
  expect(sections.length).toBeGreaterThan(0);
  for (const names of sections) expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
});

test('clicking a card opens details with a price chart, Escape closes it', async ({ page }) => {
  await step('Open Portfolio and choose the first card. Check its details open with a price chart');
  await tiles(page).first().click();
  const dlg = page.getByRole('dialog');
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('svg').first()).toBeVisible();
  await step('Press Esc. Check the details close');
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
});

test('adding a card shows it, and it survives a reload', async ({ page }) => {
  await step('Add a card called "Test Card", paid £10 and worth £15. Check there are now 11 cards');
  await addCard(page, { name: 'Test Card', paid: '10', market: '15' });
  await expect(tiles(page)).toHaveCount(11);
  await step('Reload the page. Check "Test Card" is still there');
  await page.reload();
  await expect(tiles(page)).toHaveCount(11);
  await expect(page.getByText('Test Card')).toBeVisible();
});

test('adding a card without a name shows an error and adds nothing', async ({ page }) => {
  await step('Open the Add a card form and press Add card without a name');
  await page.getByRole('button', { name: 'Add a card' }).click();
  await page.getByRole('button', { name: 'Add card', exact: true }).click();
  await step('Check it says "Enter the card name."');
  await expect(page.getByText('Enter the card name.')).toBeVisible();
  await step('Press Esc. Check there are still 10 cards');
  await page.keyboard.press('Escape');
  await expect(tiles(page)).toHaveCount(10);
});

test('removing a card needs a second click to confirm', async ({ page }) => {
  await step('Choose the first card and press Remove card. Check nothing is removed yet');
  await tiles(page).first().click();
  await page.getByRole('button', { name: 'Remove card' }).click();
  await expect(tiles(page)).toHaveCount(10);   // first click only asks
  await step('Press "Click again to remove". Check 9 cards are left');
  await page.getByRole('button', { name: 'Click again to remove' }).click();
  await expect(tiles(page)).toHaveCount(9);
});

test('a card name containing HTML is shown as text, not run', async ({ page }) => {
  await step('Add a card whose name is HTML code');
  await addCard(page, { name: '<img src=x onerror=window.__pwned=1>', paid: '1', market: '2' });
  await step('Check the name is shown as plain text and the code did not run');
  await expect(page.getByText('<img src=x onerror=window.__pwned=1>').first()).toBeVisible();
  expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
});
