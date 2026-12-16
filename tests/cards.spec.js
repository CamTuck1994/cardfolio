const { test, expect, step } = require('./helpers');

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
  await step('Open the Add a card form and search for "char"');
  await page.fill('#f-search', 'char');
  await step('Check 2 results show, with pictures');
  await expect(page.locator('.result')).toHaveCount(2);
  await expect(page.locator('.result img').first()).toBeVisible();
  await expect(page.getByRole('status').first()).toContainText('2 found');
});

test('choosing a result fills name, set and number, and the card keeps its image', async ({ page }) => {
  await step('Search for "char" and choose the second result, Charizard');
  await page.fill('#f-search', 'char');
  await page.locator('.result').nth(1).click();
  await step('Check the name, set and number are filled in');
  await expect(page.locator('#f-name')).toHaveValue('Charizard');
  await expect(page.locator('#f-set')).toHaveValue('Base Set');
  await expect(page.locator('#f-number')).toHaveValue('4/102');
  await step('Enter what you paid and the market value, then add the card. Check it has its picture');
  await page.fill('#f-paid', '100'); await page.fill('#f-market', '250');
  await page.getByRole('button', { name: 'Add card', exact: true }).click();
  await expect(page.locator('.ctile img')).toHaveCount(1);
  await step('Reload the page. Check the picture is still there');
  await page.reload();
  await expect(page.locator('.ctile img')).toHaveCount(1);
});

test('editing the name after choosing a result drops the chosen image', async ({ page }) => {
  await step('Search for "char" and choose the second result');
  await page.fill('#f-search', 'char');
  await page.locator('.result').nth(1).click();
  await expect(page.locator('.chosen')).toBeVisible();
  await step('Change the name. Check the chosen picture is dropped');
  await page.fill('#f-name', 'Something else');
  await expect(page.locator('.chosen')).toBeHidden();
});

test('when the card database is unreachable, the form still works', async ({ page }) => {
  await step('Make the card database unreachable, then search for "pika"');
  await page.route('**/api.tcgdex.net/**', (r) => r.abort());
  await page.fill('#f-search', 'pika');
  await step('Check it says the card database could not be reached');
  await expect(page.getByRole('status').first()).toContainText('Could not reach the card database');
  await step('Fill in the form by hand and add the card. Check it appears');
  await page.fill('#f-name', 'Manual Pikachu'); await page.fill('#f-paid', '5'); await page.fill('#f-market', '9');
  await page.getByRole('button', { name: 'Add card', exact: true }).click();
  await expect(page.getByText('Manual Pikachu')).toBeVisible();
});

test('a search with no matches says so', async ({ page }) => {
  await step('Search for a card that does not exist. Check it says "No cards found"');
  await page.route('**/api.tcgdex.net/**', (r) => r.fulfill({ json: [] }));
  await page.fill('#f-search', 'zzzz');
  await expect(page.getByRole('status').first()).toContainText('No cards found');
});

test('images that are not from the card image host are never used', async ({ page }) => {
  await step('Search, with a result whose picture comes from an unknown website');
  await page.route('**/api.tcgdex.net/**', (r) => r.fulfill({ json: [{ id: 'x-1', localId: '1', name: 'Evil', image: 'https://example.com/tracker' }] }));
  await page.fill('#f-search', 'evil');
  await step('Check the result shows, but without that picture');
  await expect(page.locator('.result')).toHaveCount(1);
  await expect(page.locator('.result img')).toHaveCount(0);   // placeholder art instead
});

test('your own scan can be added to a card, and removed', async ({ page }) => {
  await step('Open the first card. Check it offers "Add my scan"');
  await page.keyboard.press('Escape');
  await page.locator('.ctile').first().click();
  await expect(page.locator('label[for=scan-file]')).toHaveText('Add my scan');
  await step('Add a scan. Check the picture shows and can be replaced');
  await page.setInputFiles('#scan-file', { name: 'mine.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.locator('label[for=scan-file]')).toHaveText('Replace my scan');
  await expect(page.getByRole('dialog').locator('.art img')).toBeVisible();
  await step('Press Remove my scan. Check it offers "Add my scan" again');
  await page.getByRole('button', { name: 'Remove my scan' }).click();
  await expect(page.locator('label[for=scan-file]')).toHaveText('Add my scan');
});

test('a scan survives a reload', async ({ page }) => {
  await step('Open the first card and add a scan');
  await page.keyboard.press('Escape');
  await page.locator('.ctile').first().click();
  await page.setInputFiles('#scan-file', { name: 'mine.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.locator('label[for=scan-file]')).toHaveText('Replace my scan');
  await step('Close the card and reload the page. Check the scan is still there');
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(page.locator('.ctile img')).toHaveCount(1);
});

test('choosing a file that is not an image shows a message', async ({ page }) => {
  await step('Open the first card');
  await page.keyboard.press('Escape');
  await page.locator('.ctile').first().click();
  await step('Choose a text file instead of a picture. Check it says the file is not an image');
  await page.setInputFiles('#scan-file', { name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') });
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('not an image');
});
