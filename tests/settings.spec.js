const { test, expect } = require('./helpers');

test.beforeEach(async ({ page }) => { await page.goto('/#/settings'); });

test('theme choice applies and persists', async ({ page }) => {
  const theme = page.getByRole('group', { name: 'Theme' });
  await theme.getByRole('button', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('sample cards can be removed and added back', async ({ page }) => {
  await page.getByRole('button', { name: 'Remove sample cards' }).click();
  await page.goto('/#/portfolio');
  await expect(page.locator('.ctile')).toHaveCount(0);
  await page.goto('/#/settings');
  await page.getByRole('button', { name: 'Add sample cards back' }).click();
  await page.goto('/#/portfolio');
  await expect(page.locator('.ctile')).toHaveCount(10);
});

test('CSV download contains a header and one row per card', async ({ page }) => {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download CSV' }).click(),
  ]);
  const text = await require('fs').promises.readFile(await download.path(), 'utf8');
  const lines = text.trim().split(/\r?\n/);
  expect(lines.length).toBe(11);
  expect(lines[0].toLowerCase()).toContain('name');
});

test('Delete all cards asks twice, then empties the portfolio', async ({ page }) => {
  await page.getByRole('button', { name: 'Delete all cards' }).click();
  await page.goto('/#/portfolio');
  await expect(page.locator('.ctile')).toHaveCount(10);   // first click only asks
  await page.goto('/#/settings');
  await page.getByRole('button', { name: 'Delete all cards' }).click();
  await page.getByRole('button', { name: /sure|confirm|yes|delete/i }).last().click();
  await page.goto('/#/portfolio');
  await expect(page.locator('.ctile')).toHaveCount(0);
});
