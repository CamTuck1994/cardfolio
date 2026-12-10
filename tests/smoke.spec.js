const { test, expect } = require('./helpers');

const routes = [
  ['dashboard', 'Dashboard'],
  ['portfolio', 'Portfolio'],
  ['scan', /Scan/],
  ['grade', 'Grade estimate'],
  ['settings', 'Settings'],
  ['welcome', 'Know what your collection is worth.'],
];

for (const [route, heading] of routes) {
  test(`#/${route} loads with its heading`, async ({ page }) => {
    await page.goto('/#/' + route);
    await expect(page.locator('h1').first()).toContainText(heading);
  });
}

test('the app opens on the dashboard by default', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('h1').first()).toContainText('Dashboard');
});

test('navigation links switch pages and mark the current one', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Portfolio' }).first().click();
  await expect(page.locator('h1').first()).toContainText('Portfolio');
  await expect(page.getByRole('link', { name: 'Portfolio' }).first()).toHaveAttribute('aria-current', 'page');
});

test('no page scrolls sideways', async ({ page }) => {
  for (const [route] of routes) {
    await page.goto('/#/' + route);
    await page.locator('h1').first().waitFor();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `horizontal overflow on #/${route}`).toBeLessThanOrEqual(1);
  }
});
