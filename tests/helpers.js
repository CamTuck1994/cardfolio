const { test: playwright, expect } = require('@playwright/test');
const { step, withSteps } = require('./steps');
const { readFileSync } = require('fs');
const base = withSteps(playwright);

const FONT = [400, 500, 600, 700].map((w) => `@font-face{font-family:Inter;font-weight:${w};src:url(data:font/woff2;base64,${readFileSync(require.resolve(`@fontsource/inter/files/inter-latin-${w}-normal.woff2`), 'base64')})}`).join('');

// Every test fails if the page logs a console error or throws.
// Google Fonts is ignored: it is blocked in some test environments and is not app logic.
// Tests never touch the real card database: by default it answers "no results".
const test = base.extend({
  page: async ({ page }, use) => {
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ contentType: 'text/css', body: FONT }));   // the app's real font, without using the network
    await page.route('**/api.tcgdex.net/**', (r) => r.fulfill({ json: [] }));
    await page.route('**/api.frankfurter.dev/**', (r) => r.abort());
    await page.route('**/data/catalog/**', (r) => r.fulfill({ status: 404, body: '' }));
    await page.route('**/tcgplayer-cdn.tcgplayer.com/**', (r) => r.abort());
    await page.route('**/raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, body: '' }));
    const problems = [];
    page.on('console', (m) => {
      if (m.type() === 'error' && !/fonts\.g|ERR_TUNNEL|ERR_NAME|Failed to load resource/.test(m.text())) problems.push(m.text());
    });
    page.on('pageerror', (e) => problems.push('PAGEERROR ' + e.message));
    await use(page);
    expect(problems, 'console errors').toEqual([]);
  },
});

module.exports = { test, expect, step };
