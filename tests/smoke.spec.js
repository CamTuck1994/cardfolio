const { test, expect, step } = require('./helpers');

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
    await step(`Open the ${route} page. Check its heading appears`);
    await page.goto('/#/' + route);
    await expect(page.locator('h1').first()).toContainText(heading);
  });
}

test('the app opens on the dashboard by default', async ({ page }) => {
  await step('Open the app with no page chosen. Check the dashboard appears');
  await page.goto('/');
  await expect(page.locator('h1').first()).toContainText('Dashboard');
});

test('navigation links switch pages and mark the current one', async ({ page }) => {
  await step('Open the app and choose Portfolio in the menu');
  await page.goto('/');
  await page.getByRole('link', { name: 'Portfolio' }).first().click();
  await step('Check the Portfolio page opens, and the menu marks it as the current page');
  await expect(page.locator('h1').first()).toContainText('Portfolio');
  await expect(page.getByRole('link', { name: 'Portfolio' }).first()).toHaveAttribute('aria-current', 'page');
});

test('no page scrolls sideways', async ({ page }) => {
  await step('Open every page in turn. Check none of them scrolls sideways');
  for (const [route] of routes) {
    await page.goto('/#/' + route);
    await page.locator('h1').first().waitFor();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `horizontal overflow on #/${route}`).toBeLessThanOrEqual(1);
  }
});
