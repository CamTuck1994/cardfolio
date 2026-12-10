const { test, expect } = require('./helpers');

// 1x1 PNG standing in for card art, so tests never touch the real card database.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const SEARCH = [
  { id: 'swsh3-136', localId: '136', name: 'Furret', image: 'https://assets.tcgdex.net/en/swsh/swsh3/136' },
  { id: 'base1-4', localId: '4', name: 'Charizard', image: 'https://assets.tcgdex.net/en/base/base1/4' },
];
const DETAIL = { id: 'base1-4', localId: '4', name: 'Charizard', set: { name: 'Base Set', cardCount: { official: 102 } }, image: 'https://assets.tcgdex.net/en/base/base1/4' };

test.beforeEach(async ({ page }) => {
  await page.route('**/api.tcgdex.net/**', (r) => (/\/cards\?/.test(r.request().url()) ? r.fulfill({ json: SEARCH }) : r.fulfill({ json: DETAIL })));
  await page.route('**/assets.tcgdex.net/**', (r) => r.fulfill({ body: PNG, contentType: 'image/png' }));
  await page.goto('/#/portfolio');
  await page.getByRole('button', { name: 'Add a card' }).click();
});

test('searching shows results with images', async ({ page }) => {
  await page.fill('#f-search', 'char');
  await expect(page.locator('.result')).toHaveCount(2);
  await expect(page.locator('.result img').first()).toBeVisible();
  await expect(page.getByRole('status').first()).toContainText('2 found');
});

test('choosing a result fills name, set and number, and the card keeps its image', async ({ page }) => {
  await page.fill('#f-search', 'char');
  await page.locator('.result').nth(1).click();
  await expect(page.locator('#f-name')).toHaveValue('Charizard');
  await expect(page.locator('#f-set')).toHaveValue('Base Set');
  await expect(page.locator('#f-number')).toHaveValue('4/102');
  await page.fill('#f-paid', '100'); await page.fill('#f-market', '250');
  await page.getByRole('button', { name: 'Add card', exact: true }).click();
  await expect(page.locator('.ctile img')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('.ctile img')).toHaveCount(1);
});

test('editing the name after choosing a result drops the chosen image', async ({ page }) => {
  await page.fill('#f-search', 'char');
  await page.locator('.result').nth(1).click();
  await expect(page.locator('.chosen')).toBeVisible();
  await page.fill('#f-name', 'Something else');
  await expect(page.locator('.chosen')).toBeHidden();
});

test('when the card database is unreachable, the form still works', async ({ page }) => {
  await page.route('**/api.tcgdex.net/**', (r) => r.abort());
  await page.fill('#f-search', 'pika');
  await expect(page.getByRole('status').first()).toContainText('Could not reach the card database');
  await page.fill('#f-name', 'Manual Pikachu'); await page.fill('#f-paid', '5'); await page.fill('#f-market', '9');
  await page.getByRole('button', { name: 'Add card', exact: true }).click();
  await expect(page.getByText('Manual Pikachu')).toBeVisible();
});

test('a search with no matches says so', async ({ page }) => {
  await page.route('**/api.tcgdex.net/**', (r) => r.fulfill({ json: [] }));
  await page.fill('#f-search', 'zzzz');
  await expect(page.getByRole('status').first()).toContainText('No cards found');
});

test('images that are not from the card image host are never used', async ({ page }) => {
  await page.route('**/api.tcgdex.net/**', (r) => r.fulfill({ json: [{ id: 'x-1', localId: '1', name: 'Evil', image: 'https://example.com/tracker' }] }));
  await page.fill('#f-search', 'evil');
  await expect(page.locator('.result')).toHaveCount(1);
  await expect(page.locator('.result img')).toHaveCount(0);   // placeholder art instead
});

test('your own scan can be added to a card, and removed', async ({ page }) => {
  await page.keyboard.press('Escape');
  await page.locator('.ctile').first().click();
  await expect(page.locator('label[for=scan-file]')).toHaveText('Add my scan');
  await page.setInputFiles('#scan-file', { name: 'mine.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.locator('label[for=scan-file]')).toHaveText('Replace my scan');
  await expect(page.getByRole('dialog').locator('.art img')).toBeVisible();
  await page.getByRole('button', { name: 'Remove my scan' }).click();
  await expect(page.locator('label[for=scan-file]')).toHaveText('Add my scan');
});

test('a scan survives a reload', async ({ page }) => {
  await page.keyboard.press('Escape');
  await page.locator('.ctile').first().click();
  await page.setInputFiles('#scan-file', { name: 'mine.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.locator('label[for=scan-file]')).toHaveText('Replace my scan');
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(page.locator('.ctile img')).toHaveCount(1);
});

test('choosing a file that is not an image shows a message', async ({ page }) => {
  await page.keyboard.press('Escape');
  await page.locator('.ctile').first().click();
  await page.setInputFiles('#scan-file', { name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') });
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('not an image');
});
