import { el } from '../../js/ui.js';
import { load, area, secs, pct, when } from './data.js';

const view = document.getElementById('view');
const ICON = { passed: '✓', failed: '✕', flaky: '!', skipped: '–' };
const WORD = { passed: 'Passed', failed: 'Failed', flaky: 'Flaky', skipped: 'Skipped' };
const pill = (s) => el('span', { class: 'pill ' + s, text: ICON[s] + ' ' + WORD[s] });
const tip = el('div', { class: 'tip', role: 'status' }); document.body.append(tip);
let data;

function runStatus(r) { return r.failed ? 'failed' : r.flaky ? 'flaky' : 'passed'; }
function tile(l, v) { return el('div', { class: 'tile' }, el('span', { class: 'l', text: l }), el('span', { class: 'v', text: v })); }
function head(title, sub) { return el('div', { class: 'head' }, el('h1', { text: title }), sub ? el('p', { class: 'sub', text: sub }) : null); }
function empty(msg) { return el('div', { class: 'panel empty' }, msg); }
function link(href, text, cls) { return el('a', { href, class: cls, text }); }

/* ---- trend: one stacked bar per run ---- */
function trend(runs) {
  const W = 760, H = 220, L = 36, B = 28, T = 10;
  const n = runs.length, max = Math.max(...runs.map((r) => r.total), 1);
  const slot = (W - L) / Math.max(n, 12), bw = Math.min(28, slot * 0.7);
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'trend'); svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Bar chart of the last ${n} test runs, each split into passed, flaky, failed and skipped tests.`);
  const add = (tag, attrs, parent = svg) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.append(e); return e; };
  const y = (v) => T + (H - T - B) * (1 - v / max);
  for (const g of [0, 0.5, 1]) {
    add('line', { x1: L, x2: W, y1: y(max * g), y2: y(max * g), stroke: 'var(--line)', 'stroke-width': 1 });
    const t = add('text', { x: L - 6, y: y(max * g) + 4, 'text-anchor': 'end', 'font-size': 11, fill: 'var(--muted)' }); t.textContent = Math.round(max * g);
  }
  runs.forEach((r, i) => {
    const x = L + 6 + i * slot; let top = H - B;
    for (const [k, c] of [['passed', 'var(--c-pass)'], ['flaky', 'var(--c-warn)'], ['failed', 'var(--c-fail)'], ['skipped', 'var(--c-skip)']]) {
      const h = (r[k] / max) * (H - T - B); if (!h) continue;
      top -= h; add('rect', { x, y: top, width: bw, height: Math.max(h - 1, 1), fill: c, rx: 2 });
    }
    const hit = add('rect', { x: x - 2, y: T, width: slot, height: H - T - B, fill: 'transparent', tabindex: 0, role: 'link', 'aria-label': `${when(r.time)}: ${r.passed} passed, ${r.failed} failed, ${r.skipped} skipped` });
    const show = (e) => { tip.textContent = `${when(r.time)} · ${r.passed} passed · ${r.failed} failed · ${r.flaky} flaky · ${r.skipped} skipped`; tip.style.display = 'block'; const b = hit.getBoundingClientRect(); tip.style.left = Math.min(b.left, innerWidth - 300) + 'px'; tip.style.top = b.top - 40 + 'px'; };
    hit.addEventListener('mouseenter', show); hit.addEventListener('focus', show);
    hit.addEventListener('mouseleave', () => { tip.style.display = 'none'; }); hit.addEventListener('blur', () => { tip.style.display = 'none'; });
    hit.addEventListener('click', () => { location.hash = '#/runs/' + r.id; });
    hit.addEventListener('keydown', (e) => { if (e.key === 'Enter') location.hash = '#/runs/' + r.id; });
  });
  return svg;
}
const legend = () => el('div', { class: 'legend' }, [['passed', 'Passed'], ['flaky', 'Flaky'], ['failed', 'Failed'], ['skipped', 'Skipped']].map(([k, t]) =>
  el('span', null, el('i', { style: `background:var(--c-${k === 'passed' ? 'pass' : k === 'failed' ? 'fail' : k === 'flaky' ? 'warn' : 'skip'})` }), t)));

function runsTable(runs, limit) {
  const rows = [...runs].reverse().slice(0, limit);
  return el('div', { class: 'tablewrap' }, el('table', null,
    el('thead', null, el('tr', null, ['Run', 'Result', 'Tests', 'Failed', 'Time taken', 'Commit'].map((h, i) => el('th', { class: i > 1 && i < 5 ? 'num' : i === 5 ? 'hide-s' : null, text: h })))),
    el('tbody', null, rows.map((r) => el('tr', null,
      el('td', null, link('#/runs/' + r.id, when(r.time), 'row'), ' ', el('span', { class: 'pill src', text: r.source === 'ci' ? 'CI' : 'Local' })),
      el('td', null, pill(runStatus(r))),
      el('td', { class: 'num', text: r.total }), el('td', { class: 'num', text: r.failed }), el('td', { class: 'num', text: secs(r.durationMs) }),
      el('td', { class: 'hide-s' }, r.ciUrl ? el('a', { href: r.ciUrl, text: r.commit }) : el('span', { text: r.commit })))))));
}

/* ---- pages ---- */
function overview() {
  const { runs, library, latest } = data;
  if (!latest) return [head('Overview'), empty('No test runs recorded yet. Run npm run test:record, or push to GitHub so the workflow records one.')];
  const failing = library.filter((t) => t.inLatest && t.last.status === 'failed');
  const flaky = library.filter((t) => t.inLatest && t.flaky);
  const ran = latest.total - latest.skipped;
  const slowest = [...library].filter((t) => t.inLatest).sort((a, b) => b.avgMs - a.avgMs).slice(0, 5);
  const areas = {};
  library.filter((t) => t.inLatest).forEach((t) => { const a = (areas[area(t.file)] ||= { passed: 0, failed: 0, flaky: 0, skipped: 0 }); a[t.last.status]++; });
  return [
    head('Overview', 'Latest run ' + when(latest.time) + ' · ' + (latest.source === 'ci' ? 'GitHub Actions' : 'run on a local machine') + ' · commit ' + latest.commit),
    el('div', { class: 'tiles' }, tile('Pass rate', pct(ran ? latest.passed / ran : null)), tile('Tests in library', String(library.filter((t) => t.inLatest).length)),
      tile('Failing now', String(failing.length)), tile('Flaky', String(flaky.length)), tile('Run time', secs(latest.durationMs))),
    el('section', { class: 'panel' }, el('h2', { text: 'Recent runs' }), runs.length < 2 ? el('p', { class: 'muted', text: 'The chart appears once there are two or more runs.' }) : trend(runs.slice(-30)), runs.length < 2 ? null : legend()),
    failing.length ? el('section', { class: 'panel' }, el('h2', { text: 'Failing in the latest run' }), testTable(failing)) : el('section', { class: 'panel' }, el('h2', { text: 'Failing in the latest run' }), el('p', { class: 'muted', text: 'Nothing is failing.' })),
    el('section', { class: 'panel' }, el('h2', { text: 'By area' }), el('div', { class: 'tablewrap' }, el('table', null,
      el('thead', null, el('tr', null, ['Area', 'Passed', 'Failed', 'Flaky', 'Skipped'].map((h, i) => el('th', { class: i ? 'num' : null, text: h })))),
      el('tbody', null, Object.entries(areas).map(([a, c]) => el('tr', null, el('td', { text: a }), ['passed', 'failed', 'flaky', 'skipped'].map((k) => el('td', { class: 'num', text: c[k] })))))))),
    el('section', { class: 'panel' }, el('h2', { text: 'Slowest tests' }), el('div', { class: 'tablewrap' }, el('table', null,
      el('tbody', null, slowest.map((t) => el('tr', null, el('td', null, link('#/library/' + encodeURIComponent(t.key), t.title, 'row')), el('td', { class: 'hide-s', text: t.project }), el('td', { class: 'num', text: secs(t.avgMs) }))))))),
  ];
}

function runsPage() {
  const { runs } = data;
  return [head('Runs', 'Every recorded test run, newest first.'), runs.length ? el('section', { class: 'panel' }, runsTable(runs, 100)) : empty('No runs yet.')];
}

function runDetail(id) {
  const run = data.runs.find((r) => r.id === id);
  if (!run) return [head('Run not found'), el('p', null, link('#/runs', 'Back to all runs'))];
  const bad = run.tests.filter((t) => t.status === 'failed' || t.status === 'flaky');
  const idx = data.runs.indexOf(run), prev = data.runs[idx - 1];
  const prevStatus = new Map(prev ? prev.tests.map((t) => [t.key, t.status]) : []);
  const newFails = bad.filter((t) => t.status === 'failed' && prevStatus.get(t.key) === 'passed');
  return [
    el('p', { class: 'crumb' }, link('#/runs', 'All runs')),
    head('Run ' + when(run.time), run.message),
    el('section', { class: 'panel' }, el('dl', { class: 'kv' },
      kv('Result', pill(runStatus(run))), kv('Source', run.source === 'ci' ? 'GitHub Actions' : 'Local machine'), kv('Branch', run.branch || 'unknown'),
      kv('Commit', run.ciUrl ? el('a', { href: run.ciUrl, text: run.commit }) : run.commit), kv('Time taken', secs(run.durationMs)),
      kv('Passed / failed / flaky / skipped', `${run.passed} / ${run.failed} / ${run.flaky} / ${run.skipped}`),
      prev ? kv('Newly failing since the run before', String(newFails.length)) : null)),
    bad.length ? el('section', { class: 'panel' }, el('h2', { text: 'Failures and flaky tests' }), testTable(bad.map((t) => ({ ...t, last: t })), true)) : null,
    el('section', { class: 'panel' }, el('h2', { text: 'All tests in this run (' + run.tests.length + ')' }), testTable(run.tests.map((t) => ({ ...t, last: t })), false)),
  ];
}
const kv = (k, v) => el('div', null, el('dt', { text: k }), el('dd', null, v));

function testTable(tests, withErrors) {
  return el('div', { class: 'tablewrap' }, el('table', null,
    el('thead', null, el('tr', null, ['Test', 'Area', 'Device', 'Status', 'Time'].map((h, i) => el('th', { class: i === 4 ? 'num' : i === 1 ? 'hide-s' : null, text: h })))),
    el('tbody', null, tests.map((t) => el('tr', null,
      el('td', null, link('#/library/' + encodeURIComponent(t.key), t.title, 'row'), withErrors && t.error ? el('pre', { class: 'err', text: t.error }) : null),
      el('td', { class: 'hide-s', text: area(t.file) }), el('td', { text: t.project }), el('td', null, pill(t.last.status)), el('td', { class: 'num', text: t.last.ms ? secs(t.last.ms) : '-' }))))));
}

function libraryPage() {
  const { library } = data;
  if (!library.length) return [head('Test library'), empty('No tests recorded yet.')];
  const areas = [...new Set(library.map((t) => area(t.file)))];
  const q = el('input', { type: 'search', placeholder: 'Search tests', 'aria-label': 'Search tests' });
  const fa = el('select', { 'aria-label': 'Area' }, el('option', { value: '', text: 'All areas' }), areas.map((a) => el('option', { value: a, text: a })));
  const fs = el('select', { 'aria-label': 'Latest status' }, el('option', { value: '', text: 'Any status' }), ['passed', 'failed', 'flaky', 'skipped'].map((s) => el('option', { value: s, text: WORD[s] })));
  const fp = el('select', { 'aria-label': 'Device' }, el('option', { value: '', text: 'Any device' }), [...new Set(library.map((t) => t.project))].map((p) => el('option', { value: p, text: p })));
  const body = el('tbody'); const count = el('p', { class: 'muted small', 'aria-live': 'polite' });
  const draw = () => {
    const s = q.value.trim().toLowerCase();
    const rows = library.filter((t) => (!s || t.title.toLowerCase().includes(s)) && (!fa.value || area(t.file) === fa.value) && (!fs.value || t.last.status === fs.value || (fs.value === 'flaky' && t.flaky)) && (!fp.value || t.project === fp.value));
    count.textContent = rows.length + ' of ' + library.length + ' tests';
    body.replaceChildren(...rows.map((t) => el('tr', null,
      el('td', null, link('#/library/' + encodeURIComponent(t.key), t.title, 'row'), t.inLatest ? null : el('span', { class: 'muted small', text: ' (not in the latest run)' })),
      el('td', { class: 'hide-s', text: area(t.file) }), el('td', { text: t.project }), el('td', null, pill(t.last.status)),
      el('td', { class: 'num hide-s', text: pct(t.passRate) }), el('td', { class: 'hide-s' }, dots(t.history.slice(-20))))));
    if (!rows.length) body.append(el('tr', null, el('td', { colspan: 6, class: 'empty', text: 'No tests match those filters.' })));
  };
  [q, fa, fs, fp].forEach((c) => c.addEventListener('input', draw)); draw();
  return [head('Test library', 'Every test the suite has run, with how it has behaved over time.'),
    el('div', { class: 'filters' }, q, fa, fp, fs), count,
    el('section', { class: 'panel' }, el('div', { class: 'tablewrap' }, el('table', null,
      el('thead', null, el('tr', null, ['Test', 'Area', 'Device', 'Latest', 'Pass rate', 'Last 20 runs'].map((h, i) => el('th', { class: i === 4 ? 'num hide-s' : i === 1 || i === 5 ? 'hide-s' : null, text: h })))), body)))];
}
const dots = (h) => el('div', { class: 'dots', role: 'img', 'aria-label': 'Recent results, oldest first: ' + h.map((x) => x.status).join(', ') }, h.map((x) => el('span', { class: 'dot ' + x.status, title: WORD[x.status] + ', ' + when(x.time) })));

function testDetail(key) {
  const t = data.library.find((x) => x.key === key);
  if (!t) return [head('Test not found'), el('p', null, link('#/library', 'Back to the library'))];
  const fails = [...t.history].reverse().filter((h) => h.error).slice(0, 3);
  return [
    el('p', { class: 'crumb' }, link('#/library', 'Test library')),
    head(t.title, area(t.file) + ' · ' + t.project + ' · defined in tests/' + t.file),
    el('div', { class: 'tiles' }, tile('Latest', WORD[t.last.status]), tile('Pass rate', pct(t.passRate)), tile('Runs recorded', String(t.history.length)), tile('Average time', t.avgMs ? secs(t.avgMs) : '-')),
    el('section', { class: 'panel' }, el('h2', { text: 'History' }), dots(t.history.slice(-60)), t.flaky ? el('p', { class: 'muted small', text: 'This test has both passed and failed or needed a retry, so it may be unreliable.' }) : null),
    fails.length ? el('section', { class: 'panel' }, el('h2', { text: 'Recent errors' }), fails.map((f) => el('div', null, el('strong', { text: when(f.time) }), el('pre', { class: 'err', text: f.error })))) : null,
    el('section', { class: 'panel' }, el('h2', { text: 'Every recorded result' }), el('div', { class: 'tablewrap' }, el('table', null,
      el('thead', null, el('tr', null, ['Run', 'Status', 'Time'].map((h, i) => el('th', { class: i === 2 ? 'num' : null, text: h })))),
      el('tbody', null, [...t.history].reverse().slice(0, 50).map((h) => el('tr', null, el('td', null, link('#/runs/' + h.runId, when(h.time), 'row')), el('td', null, pill(h.status)), el('td', { class: 'num', text: h.ms ? secs(h.ms) : '-' }))))))),
  ];
}

/* ---- router ---- */
async function route() {
  tip.style.display = 'none';
  if (!data) data = await load();
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  const [r, id] = [parts[0] || 'overview', parts.slice(1).join('/')];
  let nodes, nav = r, title = 'Overview';
  if (r === 'runs' && id) { nodes = runDetail(id); nav = 'runs'; title = 'Run'; }
  else if (r === 'runs') { nodes = runsPage(); title = 'Runs'; }
  else if (r === 'library' && id) { nodes = testDetail(decodeURIComponent(id)); nav = 'library'; title = 'Test'; }
  else if (r === 'library') { nodes = libraryPage(); title = 'Test library'; }
  else { nodes = overview(); nav = 'overview'; }
  view.replaceChildren(...nodes.flat().filter(Boolean));
  document.title = title + ' · Cardfolio tests';
  document.querySelectorAll('.bar nav a').forEach((a) => (a.dataset.r === nav ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  window.scrollTo(0, 0);
}
addEventListener('hashchange', route);
route().catch((e) => { view.replaceChildren(el('p', { text: 'Could not load the test data: ' + e.message })); });
