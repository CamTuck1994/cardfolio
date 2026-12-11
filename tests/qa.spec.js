// Tests for our own test-management site (qa/): the release gate, requirement coverage, run comparison, report and CSV export.
const { test, expect } = require('./helpers');

const keys = [
  ['dashboard.spec.js :: shows the chart :: desktop', 'dashboard.spec.js', 'shows the chart', 'desktop'],
  ['portfolio.spec.js :: adds a card :: desktop', 'portfolio.spec.js', 'adds a card', 'desktop'],
  ['performance.spec.js :: first screen under 3s :: desktop', 'performance.spec.js', 'first screen under 3s', 'desktop'],
  ['performance.spec.js :: pokemon.json is well formed :: desktop', 'performance.spec.js', 'pokemon.json is well formed', 'desktop'],
  ['grade.spec.js :: old test :: desktop', 'grade.spec.js', 'old test', 'desktop'],
];
const run = (id, t, extra) => Object.assign({ id, time: '2026-12-0' + t + 'T10:00:00Z', source: 'ci', commit: 'abc000' + t, message: 'change ' + t, branch: 'main', durationMs: 60000, total: 0, passed: 0, failed: 0, flaky: 0, skipped: 0 }, extra);
function store(overrides = {}) {
  const r1 = run('R1', 1, { total: 4, passed: 3, failed: 1, t: [[0, 0, 500, 0], [1, 1, 900, 0, 'Error: expected 1'], [2, 0, 1000, 0], [4, 0, 300, 0]] });
  const r2 = run('R2', 2, Object.assign({ total: 4, passed: 4, t: [[0, 0, 5000, 0], [1, 0, 900, 0], [2, 0, 1000, 0], [3, 0, 100, 0]], durationMs: 70000 }, overrides));
  return { v: 2, keys, runs: [r1, r2] };
}
const reqs = [
  { id: 'REQ-01', title: 'Dashboard', priority: 'P1', files: ['dashboard.spec.js'] },
  { id: 'REQ-02', title: 'Portfolio', priority: 'P1', files: ['portfolio.spec.js'] },
  { id: 'REQ-09', title: 'Performance', priority: 'P1', files: ['performance.spec.js'], not_title_match: 'is well formed' },
  { id: 'REQ-10', title: 'Catalogue data', priority: 'P1', files: ['performance.spec.js'], title_match: 'is well formed' },
  { id: 'REQ-99', title: 'Nothing tests this', priority: 'P2', files: ['nothing.spec.js'] },
];
async function open(page, hash, data = store(), requirements = reqs) {
  await page.route('**/qa/data/runs.json', (r) => r.fulfill({ json: data }));
  await page.route('**/qa/requirements.json', (r) => r.fulfill({ json: requirements }));
  await page.goto('/qa/' + hash);
}

test('the compact run format is read, and the library lists every test', async ({ page }) => {
  await open(page, '#/library');
  await expect(page.locator('tbody tr')).toHaveCount(5);
  await expect(page.getByText('5 of 5 tests')).toBeVisible();
});

test('the older run format still loads', async ({ page }) => {
  const old = store().runs.map((r) => { const { t, ...rest } = r; return { ...rest, tests: t.map(([k, s, ms]) => ({ key: keys[k][0], file: keys[k][1], title: keys[k][2], project: keys[k][3], status: ['passed', 'failed', 'flaky', 'skipped'][s], ms })) }; });
  await open(page, '#/library', old);
  await expect(page.locator('tbody tr')).toHaveCount(5);
});

test('the gate says not ready when a requirement has no tests', async ({ page }) => {
  await open(page, '#/');
  await expect(page.locator('.verdict')).toHaveText('Not ready to release');
  await expect(page.locator('.rules li.no')).toContainText('Every requirement covered and passing');
});

test('the gate says ready when everything holds', async ({ page }) => {
  await open(page, '#/', store(), reqs.slice(0, 4));
  await expect(page.locator('.verdict')).toHaveText('Ready to release');
  await expect(page.locator('.rules li.no')).toHaveCount(0);
});

test('a failing test or a local run stops the release', async ({ page }) => {
  await open(page, '#/', store({ failed: 1, passed: 3, t: [[0, 1, 1, 0, 'boom'], [1, 0, 1, 0], [2, 0, 1, 0], [3, 0, 1, 0]], source: 'local' }), reqs.slice(0, 4));
  await expect(page.locator('.verdict')).toHaveText('Not ready to release');
  await expect(page.locator('.rules li.no')).toHaveCount(3);          // failing test, requirement failing, local run
});

test('a failed performance budget is called out', async ({ page }) => {
  await open(page, '#/', store({ t: [[0, 0, 1, 0], [1, 0, 1, 0], [2, 1, 1, 0, 'too slow'], [3, 0, 1, 0]] }), reqs.slice(0, 4));
  await expect(page.locator('.rules li.no', { hasText: 'Performance budgets met' })).toBeVisible();
});

test('requirements show coverage and status', async ({ page }) => {
  await open(page, '#/requirements');
  await expect(page.locator('tr[data-req="REQ-01"]')).toContainText('Passing');
  await expect(page.locator('tr[data-req="REQ-99"]')).toContainText('No tests');
  await expect(page.locator('tr[data-req="REQ-09"] td.num')).toHaveText('1');       // the data-health test is not counted here
  await expect(page.locator('tr[data-req="REQ-10"] td.num')).toHaveText('1');
  await page.getByRole('link', { name: 'Nothing tests this' }).click();
  await expect(page.getByText('No test covers this requirement yet')).toBeVisible();
});

test('comparing runs shows what broke, what was fixed, what is new and what got slower', async ({ page }) => {
  await open(page, '#/compare/R1/R2');
  const sec = (n) => page.locator(`section[data-sec^="${n}"]`);
  await expect(sec('Fixed')).toContainText('adds a card');
  await expect(sec('Newly failing')).toContainText('Nothing broke');
  await expect(sec('New tests')).toContainText('is well formed');
  await expect(sec('Removed tests')).toContainText('old test');
  await expect(sec('Much slower')).toContainText('shows the chart');            // 0.5s to 5s
});

test('comparing the other way round shows the new failure', async ({ page }) => {
  await open(page, '#/compare/R2/R1');
  await expect(page.locator('section[data-sec^="Newly failing"]')).toContainText('adds a card');
});

test('the release report can be downloaded as a CSV of the run', async ({ page }) => {
  await open(page, '#/report');
  await expect(page.getByRole('heading', { name: 'Release report' })).toBeVisible();
  await expect(page.getByText('Sign-off')).toBeVisible();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download this run as CSV' }).click()]);
  expect(dl.suggestedFilename()).toBe('cardfolio-test-run-R2.csv');
  const text = require('fs').readFileSync(await dl.path(), 'utf8');
  expect(text.split('\n')[0]).toBe('"Area","Test","Device","Status","Milliseconds","Error"');
  expect(text.split('\n')).toHaveLength(5);
});

test('with only one run, comparing explains why it cannot', async ({ page }) => {
  const s = store(); s.runs = [s.runs[0]];
  await open(page, '#/compare', s);
  await expect(page.getByText('at least two runs')).toBeVisible();
});

test('the library can be filtered by test type', async ({ page }) => {
  await open(page, '#/library');
  await page.getByLabel('Type').selectOption('Data health');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByLabel('Type').selectOption('Performance');
  await expect(page.locator('tbody tr')).toHaveCount(1);
});

test('a test that flips between pass and fail is marked flaky', async ({ page }) => {
  const s = store(); const mk = (id, n, st) => run(id, n, { total: 1, t: [[0, st, 1, 0]] });
  s.runs = [mk('A', 1, 0), mk('B', 2, 1), mk('C', 3, 0), mk('D', 4, 0)];
  await open(page, '#/', s, reqs.slice(0, 1));
  await expect(page.locator('.rules li.no', { hasText: 'No flaky tests' })).toBeVisible();
});
