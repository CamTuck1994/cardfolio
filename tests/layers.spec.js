const { test, expect, step } = require('./helpers');

test('the dashboard is made of four stacked sheets that pin while you scroll', async ({ page }) => {
  await step('Open the dashboard. Check it has 4 stacked sheets');
  await page.goto('/#/dashboard');
  await expect(page.locator('.layers .layer')).toHaveCount(4);
  await expect(page.locator('.layers .layer').first()).toHaveCSS('position', 'sticky');
});

test('the welcome tour has four sheets and working links', async ({ page }) => {
  await step('Open the welcome tour. Check it has 4 sheets');
  await page.goto('/#/welcome');
  await expect(page.locator('.welcome .layer')).toHaveCount(4);
  await step('Press "Open the dashboard". Check the dashboard opens');
  await page.getByRole('link', { name: 'Open the dashboard' }).first().click();
  await expect(page.locator('h1').first()).toContainText('Dashboard');
});

test('scrolling makes the sheet underneath recede', async ({ page }) => {
  await step('Open the welcome tour');
  await page.goto('/#/welcome');
  await step('Scroll down. Check the first sheet shrinks back');
  await page.evaluate(() => window.scrollTo(0, 450));
  await expect.poll(async () => page.locator('.welcome .layer').first().evaluate((e) => e.style.transform)).toContain('scale(');
});

test('with reduced motion, sheets are plain blocks with no pinning or scaling', async ({ page }) => {
  await step('Turn on reduced motion and open the welcome tour. Check the sheets are plain blocks');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#/welcome');
  await expect(page.locator('.layers')).toHaveClass(/flat/);
  await expect(page.locator('.welcome .layer').first()).toHaveCSS('position', 'static');
  await step('Scroll down. Check the first sheet does not shrink');
  await page.evaluate(() => window.scrollTo(0, 450));
  expect(await page.locator('.welcome .layer').first().evaluate((e) => e.style.transform)).toBe('');
});

test('every sheet can be read to the bottom on a short screen', async ({ page }) => {
  await step('Open the dashboard on a short screen');
  await page.setViewportSize({ width: 1100, height: 500 });
  await page.goto('/#/dashboard');
  await step('Check there are 4 sheets, and the tallest can be read to the bottom');
  const bottoms = await page.locator('.layers .layer').evaluateAll((ls) => ls.map((l) => Math.round(l.getBoundingClientRect().height)));
  expect(bottoms.length).toBe(4);
  // The tallest sheet is taller than the screen: it must pin by its bottom, i.e. with a negative top.
  const tops = await page.locator('.layers .layer').evaluateAll((ls) => ls.map((l) => parseFloat(l.style.top)));
  const i = bottoms.indexOf(Math.max(...bottoms));
  expect(tops[i]).toBeLessThan(0);
});
