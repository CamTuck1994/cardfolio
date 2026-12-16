// Raises each defect as a GitHub issue, unless it already has an open one.
// A visual defect seen by many tests is raised once. Other failures are raised once per test.
// Runs in GitHub after a failed run on main. Add --preview to print the issues instead.
const r = require('./report-results')();
const { GITHUB_REPOSITORY: repo, GITHUB_TOKEN: token, GITHUB_SHA: sha = '', REPORT_URL: report, GITHUB_API_URL: api = 'https://api.github.com' } = process.env;
const preview = process.argv.includes('--preview');
const safe = s => s.replace(/@/g, '@​');   // so text from the app can never notify anyone

const call = async (path, options = {}) => {
  const res = await fetch(`${api}/repos/${repo}${path}`, { ...options, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' } });
  if (!res.ok) throw new Error(`GitHub said ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
};

(async () => {
  const groups = new Map();
  for (const c of r ? r.checks.filter(c => c.status === 'failed') : []) {
    const visual = /^nothing should be cut off/.test(c.why.check || '');
    const name = visual ? `Looks wrong: ${c.why.actual}`.slice(0, 200) : `Test failed: ${c.title}`;
    groups.set(name, [...(groups.get(name) || []), c]);
  }
  if (!groups.size) return console.log('No failed tests to raise.');
  const open = new Set();
  if (!preview) for (let page = 1; ; page++) {
    const found = await call(`/issues?state=open&per_page=100&page=${page}`);
    found.forEach(i => open.add(i.title));
    if (found.length < 100) break;
  }
  const all = [...groups];
  for (const [name, fails] of all.slice(0, 10)) {
    const tests = [...new Set(fails.map(x => x.title))], f = fails[0], at = f.steps.findIndex(s => s.failed);
    const body = safe([
      `**Where:** ${f.area}, on ${[...new Set(fails.map(x => x.device))].join(' and ')}`,
      `**Steps**\n${f.steps.map((s, i) => `${i + 1}. ${s.words}${i === at ? ' **(failed here)**' : ''}`).join('\n')}`,
      [f.why.check && `**Check:** ${f.why.check}`, f.why.expected && `**Expected:** ${f.why.expected}`, `**What happened:** ${f.why.actual}`].filter(Boolean).join('\n'),
      tests.length > 1 && `**Also seen in:** ${tests.length - 1} other test${tests.length > 2 ? 's' : ''}`,
      report && `[Open the report with pictures](${report}) (kept for 30 days)`,
      `Raised automatically by the tests${sha ? ` for version ${sha.slice(0, 7)}` : ''}.`,
    ].filter(Boolean).join('\n\n'));
    if (preview) console.log(`\n=== ${name}\n${body}`);
    else if (open.has(name)) console.log(`Already open: ${name}`);
    else console.log(`Raised #${(await call('/issues', { method: 'POST', body: JSON.stringify({ title: name, body, labels: ['bug'] }) })).number}: ${name}`);
  }
  if (all.length > 10) console.log(`${all.length - 10} more defects were not raised, because so many at once usually share one cause. See the report.`);
})().catch(e => { console.error(e.message); process.exit(1); });
