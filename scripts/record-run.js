// Turns playwright-results.json into one entry in qa/data/runs.json.
// Usage: node scripts/record-run.js [--source ci|local]
const fs = require('fs');
const { execSync } = require('child_process');

const SRC = 'playwright-results.json';
const OUT = 'qa/data/runs.json';
const KEEP = 200; // newest runs kept

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : d; };
const strip = (s) => String(s || '').replace(/\u001b\[[0-9;]*m/g, '');
const git = (c) => { try { return execSync(c, { encoding: 'utf8' }).trim(); } catch { return ''; } };

const report = JSON.parse(fs.readFileSync(SRC, 'utf8'));
const tests = [];

(function walk(suite, file) {
  file = suite.file || file;
  for (const spec of suite.specs || []) {
    for (const t of spec.tests || []) {
      const results = t.results || [];
      const last = results[results.length - 1] || {};
      let status = t.status === 'expected' ? 'passed' : t.status === 'skipped' ? 'skipped' : t.status === 'flaky' ? 'flaky' : 'failed';
      const err = strip((last.error && (last.error.message || last.error.value)) || '').split('\n').filter(Boolean).slice(0, 6).join('\n');
      tests.push({
        key: `${file} :: ${spec.title} :: ${t.projectName}`,
        file, title: spec.title, project: t.projectName,
        status, ms: Math.round(results.reduce((a, r) => a + (r.duration || 0), 0)),
        retries: Math.max(0, results.length - 1),
        error: status === 'failed' || status === 'flaky' ? err : undefined,
      });
    }
  }
  (suite.suites || []).forEach((s) => walk(s, file));
}) ({ suites: report.suites || [] }, '');

const count = (s) => tests.filter((t) => t.status === s).length;
const now = new Date();
const run = {
  id: now.toISOString().replace(/[-:.]/g, '').slice(0, 15),
  time: now.toISOString(),
  source: arg('source', process.env.CI ? 'ci' : 'local'),
  commit: (process.env.GITHUB_SHA || git('git rev-parse HEAD')).slice(0, 7),
  message: git('git log -1 --pretty=%s'),
  branch: process.env.GITHUB_REF_NAME || git('git rev-parse --abbrev-ref HEAD'),
  ciUrl: process.env.GITHUB_RUN_ID ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : undefined,
  durationMs: Math.round((report.stats && report.stats.duration) || tests.reduce((a, t) => a + t.ms, 0)),
  total: tests.length, passed: count('passed'), failed: count('failed'), flaky: count('flaky'), skipped: count('skipped'),
};

// Storage format v2 keeps each test's name once, and each run holds short [testIndex, status, ms, retries, error] rows.
// This keeps 200 runs of 400+ tests small. qa/js/data.js reads both this and the older format.
const CODE = { passed: 0, failed: 1, flaky: 2, skipped: 3 }, NAME = ['passed', 'failed', 'flaky', 'skipped'];
let store = { v: 2, keys: [], runs: [] };
if (fs.existsSync(OUT)) {
  const old = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  if (Array.isArray(old)) {                       // migrate the first format
    for (const r of old) {
      const t = r.tests; delete r.tests; r.t = t.map((x) => [keyIndex(x), CODE[x.status], x.ms, x.retries, x.error]);
      store.runs.push(r);
    }
  } else store = old;
}
function keyIndex(x) {
  const k = store.keys.findIndex((e) => e[0] === x.key);
  if (k > -1) return k;
  return store.keys.push([x.key, x.file, x.title, x.project]) - 1;
}
run.t = tests.map((x) => [keyIndex(x), CODE[x.status], x.ms, x.retries, x.error]);
store.runs.push(run);
store.runs = store.runs.slice(-KEEP);
const used = new Set(store.runs.flatMap((r) => r.t.map((x) => x[0])));      // drop names no run uses any more
const remap = new Map(); const keys = [];
store.keys.forEach((k, i) => { if (used.has(i)) remap.set(i, keys.push(k) - 1); });
store.keys = keys; store.runs.forEach((r) => r.t.forEach((x) => { x[0] = remap.get(x[0]); }));
fs.mkdirSync('qa/data', { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(store));
console.log(`Recorded run ${run.id}: ${run.passed} passed, ${run.failed} failed, ${run.flaky} flaky, ${run.skipped} skipped`);

// A readable summary on the GitHub Actions run page.
if (process.env.GITHUB_STEP_SUMMARY) {
  const bad = tests.filter((t) => t.status === 'failed' || t.status === 'flaky');
  const md = [`## Test run: ${run.failed ? 'FAILED' : run.flaky ? 'passed with flaky tests' : 'all passed'}`, '',
    '| Passed | Failed | Flaky | Skipped | Time |', '|---|---|---|---|---|', `| ${run.passed} | ${run.failed} | ${run.flaky} | ${run.skipped} | ${Math.round(run.durationMs / 1000)}s |`, '',
    bad.length ? '### Needs attention\n' + bad.map((t) => `- **${t.status}** ${t.title} (${t.project}, ${t.file})`).join('\n') : 'Nothing needs attention.', '',
    'Full history, comparisons and the release report are on the test management site (/qa/).'].join('\n');
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');
}
