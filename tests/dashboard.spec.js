const { test, expect } = require('./helpers');

test('shows market value, sample banner and the chart', async ({ page }) => {
  await page.goto('/#/dashboard');
  await expect(page.locator('.hero-figure')).toHaveText(/^£[\d,]+\.\d{2}$/);
  await expect(page.getByText('sample cards with made-up prices')).toBeVisible();
  await expect(page.locator('.viz svg').first()).toBeVisible();
});

test('hovering the chart shows both series, market value first', async ({ page, isMobile }) => {
  test.skip(isMobile, 'hover is a mouse interaction');
  await page.goto('/#/dashboard');
  await page.locator('.viz svg').first().scrollIntoViewIfNeeded();
  const box = await page.locator('.viz svg').first().boundingBox();
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2);
  const tip = page.locator('.tip').first();
  await expect(tip).toContainText('Market value');
  await expect(tip).toContainText('Amount paid');
  const text = await tip.innerText();
  expect(text.indexOf('Market value')).toBeLessThan(text.indexOf('Amount paid'));
});

test('changing the time range updates the movers heading', async ({ page }) => {
  await page.goto('/#/dashboard');
  const range = page.getByRole('group', { name: 'Time range' });
  await range.getByRole('button', { name: '1M' }).click();
  await expect(range.getByRole('button', { name: '1M' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#mv-h')).not.toHaveText(/1 year/i);
});

test('the chart can be shown as a table', async ({ page }) => {
  await page.goto('/#/dashboard');
  await page.getByRole('button', { name: /table/i }).click();
  await expect(page.getByRole('columnheader', { name: 'Market value' })).toBeVisible();
});

test('with no cards, the dashboard invites you to add one', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByRole('button', { name: 'Remove sample cards' }).click();
  await page.goto('/#/dashboard');
  await expect(page.getByText('No cards yet')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Go to Portfolio' })).toBeVisible();
});
