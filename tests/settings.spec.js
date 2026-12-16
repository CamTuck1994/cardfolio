const { test, expect, step } = require('./helpers');

test.beforeEach(async ({ page }) => { await page.goto('/#/settings'); });

test('theme choice applies and persists', async ({ page }) => {
  await step('Open Settings and choose the Dark theme. Check the page goes dark');
  const theme = page.getByRole('group', { name: 'Theme' });
  await theme.getByRole('button', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await step('Reload the page. Check it is still dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('sample cards can be removed and added back', async ({ page }) => {
  await step('Open Settings and remove the sample cards');
  await page.getByRole('button', { name: 'Remove sample cards' }).click();
  await step('Open Portfolio. Check it is empty');
  await page.goto('/#/portfolio');
  await expect(page.locator('.ctile')).toHaveCount(0);
  await step('Go back to Settings and add the sample cards back');
  await page.goto('/#/settings');
  await page.getByRole('button', { name: 'Add sample cards back' }).click();
  await step('Open Portfolio. Check all 10 cards are back');
  await page.goto('/#/portfolio');
  await expect(page.locator('.ctile')).toHaveCount(10);
});

test('CSV download contains a header and one row per card', async ({ page }) => {
  await step('Open Settings and press Download CSV');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download CSV' }).click(),
  ]);
  await step('Check the file has a heading row and one row for each of the 10 cards');
  const text = await require('fs').promises.readFile(await download.path(), 'utf8');
  const lines = text.trim().split(/\r?\n/);
  expect(lines.length).toBe(11);
  expect(lines[0].toLowerCase()).toContain('name');
});

test('Delete all cards asks twice, then empties the portfolio', async ({ page }) => {
  await step('Open Settings and press Delete all cards once');
  await page.getByRole('button', { name: 'Delete all cards' }).click();
  await step('Open Portfolio. Check all 10 cards are still there');
  await page.goto('/#/portfolio');
  await expect(page.locator('.ctile')).toHaveCount(10);   // first click only asks
  await step('Go back to Settings, press Delete all cards and confirm');
  await page.goto('/#/settings');
  await page.getByRole('button', { name: 'Delete all cards' }).click();
  await page.getByRole('button', { name: /sure|confirm|yes|delete/i }).last().click();
  await step('Open Portfolio. Check it is empty');
  await page.goto('/#/portfolio');
  await expect(page.locator('.ctile')).toHaveCount(0);
});
