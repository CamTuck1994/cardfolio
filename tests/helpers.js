const { test: base, expect } = require('@playwright/test');

// Every test fails if the page logs a console error or throws.
// Google Fonts is ignored: it is blocked in some test environments and is not app logic.
const test = base.extend({
  page: async ({ page }, use) => {
    const problems = [];
    page.on('console', (m) => {
      if (m.type() === 'error' && !/fonts\.g|ERR_TUNNEL|ERR_NAME|Failed to load resource/.test(m.text())) problems.push(m.text());
    });
    page.on('pageerror', (e) => problems.push('PAGEERROR ' + e.message));
    await use(page);
    expect(problems, 'console errors').toEqual([]);
  },
});

module.exports = { test, expect };
