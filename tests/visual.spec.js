// Opens every screen at more sizes than the other tests. Each step checks that nothing is cut off,
// overlapping or off the screen (see visual.js), from the top of the page to the bottom.
const { test, expect, step } = require('./helpers');

const SIZES = { desktop: [['laptop', 1024, 768], ['tablet', 768, 1024]], phone: [['small phone', 360, 740]] };
const PAGES = [['Dashboard', '/#/dashboard'], ['Portfolio', '/#/portfolio'], ['Sets', '/#/sets'], ['Wishlist', '/#/wishlist'], ['Scan', '/#/scan'], ['Grade', '/#/grade'], ['Settings', '/#/settings'], ['Welcome tour', '/#/welcome'],
  ['Test site overview', '/qa/#/'], ['Test site library', '/qa/#/library'], ['Test site requirements', '/qa/#/requirements'], ['Test site compare', '/qa/#/compare'], ['Test site report', '/qa/#/report']];

for (const [name, url] of PAGES) {
  test(`${name} looks right at every size`, async ({ page }) => {
    for (const [size, width, height] of SIZES[test.info().project.name]) {
      await step(`Open the ${name} page on a ${size} (${width}px wide)`);
      await page.setViewportSize({ width, height });
      await page.goto(url);
      await expect(page.locator('h1').first()).toBeVisible();
      const full = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = height * 0.8, n = 1; y < full - height * 0.2 && n <= 3; y += height * 0.8, n++) {
        await step(`Scroll down on the ${size}, part ${n}`);
        await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      }
    }
  });
}

test('Card details and forms look right at every size', async ({ page }) => {
  for (const [size, width, height] of SIZES[test.info().project.name]) {
    await step(`Open a card's details on a ${size} (${width}px wide)`);
    await page.setViewportSize({ width, height });
    await page.goto('/#/portfolio');
    await page.locator('.ctile').first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await step(`Open the Add a card form on the ${size}`);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Add a card' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await step(`Open Import on the ${size}`);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Import' }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await step(`Close Import on the ${size}`);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
});
