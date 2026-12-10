const { test, expect } = require('./helpers');

test('the dashboard is made of three stacked sheets that pin while you scroll', async ({ page }) => {
  await page.goto('/#/dashboard');
  await expect(page.locator('.layers .layer')).toHaveCount(3);
  await expect(page.locator('.layers .layer').first()).toHaveCSS('position', 'sticky');
});

test('the welcome tour has four sheets and working links', async ({ page }) => {
  await page.goto('/#/welcome');
  await expect(page.locator('.welcome .layer')).toHaveCount(4);
  await page.getByRole('link', { name: 'Open the dashboard' }).first().click();
  await expect(page.locator('h1').first()).toContainText('Dashboard');
});

test('scrolling makes the sheet underneath recede', async ({ page }) => {
  await page.goto('/#/welcome');
  await page.evaluate(() => window.scrollTo(0, 450));
  await expect.poll(async () => page.locator('.welcome .layer').first().evaluate((e) => e.style.transform)).toContain('scale(');
});

test('with reduced motion, sheets are plain blocks with no pinning or scaling', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#/welcome');
  await expect(page.locator('.layers')).toHaveClass(/flat/);
  await expect(page.locator('.welcome .layer').first()).toHaveCSS('position', 'static');
  await page.evaluate(() => window.scrollTo(0, 450));
  expect(await page.locator('.welcome .layer').first().evaluate((e) => e.style.transform)).toBe('');
});

test('every sheet can be read to the bottom on a short screen', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 500 });
  await page.goto('/#/dashboard');
  const bottoms = await page.locator('.layers .layer').evaluateAll((ls) => ls.map((l) => Math.round(l.getBoundingClientRect().height)));
  expect(bottoms.length).toBe(3);
  // The tallest sheet is taller than the screen: it must pin by its bottom, i.e. with a negative top.
  const tops = await page.locator('.layers .layer').evaluateAll((ls) => ls.map((l) => parseFloat(l.style.top)));
  const i = bottoms.indexOf(Math.max(...bottoms));
  expect(tops[i]).toBeLessThan(0);
});
