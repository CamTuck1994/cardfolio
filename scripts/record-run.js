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
  tests,
};

const runs = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : [];
runs.push(run);
fs.mkdirSync('qa/data', { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(runs.slice(-KEEP)));
console.log(`Recorded run ${run.id}: ${run.passed} passed, ${run.failed} failed, ${run.flaky} flaky, ${run.skipped} skipped`);
