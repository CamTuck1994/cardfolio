const { test, expect, step } = require('./helpers');

test('shows market value, sample banner and the chart', async ({ page }) => {
  await step('Open the dashboard');
  await page.goto('/#/dashboard');
  await step('Check it shows a total in pounds, the sample cards message and the chart');
  await expect(page.locator('.hero-figure')).toHaveText(/^£[\d,]+\.\d{2}$/);
  await expect(page.getByText('sample cards with made-up prices')).toBeVisible();
  await expect(page.locator('.viz svg').first()).toBeVisible();
});

test('hovering the chart shows both series, market value first', async ({ page, isMobile }) => {
  test.skip(isMobile, 'hover is a mouse interaction');
  await step('Open the dashboard and scroll to the chart');
  await page.goto('/#/dashboard');
  await page.locator('.viz svg').first().scrollIntoViewIfNeeded();
  await step('Move the mouse over the chart. Check the label shows Market value, then Amount paid');
  const box = await page.locator('.viz svg').first().boundingBox();
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2);
  const tip = page.locator('.tip').first();
  await expect(tip).toContainText('Market value');
  await expect(tip).toContainText('Amount paid');
  const text = await tip.innerText();
  expect(text.indexOf('Market value')).toBeLessThan(text.indexOf('Amount paid'));
});

test('changing the time range updates the movers heading', async ({ page }) => {
  await step('Open the dashboard');
  await page.goto('/#/dashboard');
  await step('Choose 1M. Check the button is selected and the movers heading no longer says 1 year');
  const range = page.getByRole('group', { name: 'Time range' });
  await range.getByRole('button', { name: '1M' }).click();
  await expect(range.getByRole('button', { name: '1M' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#mv-h')).not.toHaveText(/1 year/i);
});

test('the chart can be shown as a table', async ({ page }) => {
  await step('Open the dashboard');
  await page.goto('/#/dashboard');
  await step('Choose the table view. Check a table with a Market value column appears');
  await page.getByRole('button', { name: /table/i }).click();
  await expect(page.getByRole('columnheader', { name: 'Market value' })).toBeVisible();
});

test('with no cards, the dashboard invites you to add one', async ({ page }) => {
  await step('Open Settings and remove the sample cards');
  await page.goto('/#/settings');
  await page.getByRole('button', { name: 'Remove sample cards' }).click();
  await step('Open the dashboard. Check it says "No cards yet" and links to Portfolio');
  await page.goto('/#/dashboard');
  await expect(page.getByText('No cards yet')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Go to Portfolio' })).toBeVisible();
});
