const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [
    process.env.CI ? ['github'] : ['list'],
    ['json', { outputFile: 'playwright-results.json' }],
    ...(process.env.CI ? [['html', { open: 'never' }]] : []),
  ],
  use: { baseURL: 'http://localhost:8123/', trace: 'retain-on-failure', serviceWorkers: 'block' },   // the offline tests turn this back on
  webServer: {
    command: 'python3 -m http.server 8123',
    url: 'http://localhost:8123/',
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
});
