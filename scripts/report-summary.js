// The short report shown on each run's page in GitHub. Locally it prints: node scripts/report-summary.js
const { appendFileSync } = require('fs');
const LABEL = { passed: '✅ Passed', failed: '❌ Failed', flaky: '⚠️ Passed on retry', skipped: '➖ Not run' };
const out = text => process.env.GITHUB_STEP_SUMMARY ? appendFileSync(process.env.GITHUB_STEP_SUMMARY, text) : process.stdout.write(text);

const r = require('./report-results')();
if (!r) {
  out('# ❌ The tests did not run\n\nThere are no results, so something went wrong before testing started. Open the **playwright** job to see which step failed.\n');
  process.exit(0);
}
const cell = s => s.replace(/[\\`*_<>|]/g, '\\$&');
const code = s => '```text\n' + s.slice(0, 1500).replace(/```/g, "'''") + '\n```\n\n';
const name = s => s[0].toUpperCase() + s.slice(1);
const failed = r.checks.filter(c => c.status === 'failed'), flaky = r.checks.filter(c => c.status === 'flaky');

let md = '';
if (r.problems.length || !r.checks.length) md += '# ❌ The test run had a problem\n\nSome or all tests may not have run.\n\n';
else if (failed.length) md += `# ❌ ${failed.length} of ${r.checks.length} checks failed\n\n`;
else if (flaky.length) md += '# ⚠️ No failures, but check the notes below\n\n';
else md += `# ✅ All ${r.checks.length - r.count('skipped')} checks passed\n\n`;

if (process.env.REPORT_URL) md += `### 🖼️ [Open the report with pictures](${process.env.REPORT_URL})\n\nEvery test, step by step, with a picture of each step.\n\n`;
md += `**${r.count('passed')}** passed · **${failed.length}** failed · **${flaky.length}** passed on retry · **${r.count('skipped')}** not run · took ${r.seconds} seconds\n\n`;
md += `${r.rows.length} tests, each run on: ${r.devices.join(' and ')}.\n\n`;
for (const e of r.problems) md += code(e);

if (failed.length) {
  md += '## What failed\n\n';
  const groups = new Map();   // the same failure on desktop and phone is shown once
  for (const c of failed) {
    const at = c.steps.findIndex(s => s.failed), key = [c.file, c.title, at, c.why.expected, c.why.actual].join('|');
    if (groups.has(key)) groups.get(key).on.push(c.device); else groups.set(key, { ...c, at, on: [c.device] });
  }
  for (const g of groups.values()) {
    md += `### ❌ ${cell(g.title)}\n\n- **Where:** ${g.area}, on ${g.on.join(' and ')}\n`;
    if (g.at >= 0) md += `- **Failed at step ${g.at + 1}:** ${cell(g.steps[g.at].words)}\n`;
    if (g.why.check) md += `- **Check:** ${cell(g.why.check)}\n`;
    if (g.why.expected) md += `- **Expected:** ${cell(g.why.expected)}\n`;
    md += `- **What happened:** ${cell(g.why.actual)}\n\n<details><summary>Technical details</summary>\n\n${code(g.error)}</details>\n\n`;
  }
}
if (flaky.length) md += '## Passed on the second try\n\nThese failed once, then passed. If a test keeps appearing here, it needs a look.\n\n' + flaky.map(c => `- ${cell(c.title)} (${c.device})`).join('\n') + '\n\n';

md += `## Results by area\n\n| Area | Tests | ${r.devices.map(name).join(' | ')} |\n| --- | --- | ${r.devices.map(() => '---').join(' | ')} |\n`;
for (const a of r.areas) md += `| ${a.name} | ${a.rows.length} | ` + r.devices.map(d => {
  const ran = a.rows.filter(t => t.devices[d] && t.devices[d].status !== 'skipped'), ok = ran.filter(t => ['passed', 'flaky'].includes(t.devices[d].status)).length;
  return `${ok === ran.length ? '✅' : '❌'} ${ok} of ${ran.length}`;
}).join(' | ') + ' |\n';

md += '\n## Every test and its steps\n\nSelect a test to see its steps.\n\n';
for (const a of r.areas) {
  md += `### ${a.name}\n\n`;
  for (const t of a.rows) {
    const runs = Object.entries(t.devices), steps = runs.map(([, d]) => d.steps).sort((x, y) => y.length - x.length)[0];
    md += `<details><summary>${t.title.replace(/&/g, '&amp;').replace(/</g, '&lt;')}: ${runs.map(([d, x]) => `${d} ${LABEL[x.status]}`).join(', ')}</summary>\n\n${steps.map((s, i) => `${i + 1}. ${cell(s.words)}`).join('\n')}\n\n</details>\n\n`;
  }
}
out(md);
