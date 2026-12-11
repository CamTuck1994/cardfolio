// Loads the run history and works out everything the pages show.
const NAME = ['passed', 'failed', 'flaky', 'skipped'];

// Accepts the compact format written by scripts/record-run.js (v2) and the older one (an array of runs with full test rows).
export function expand(raw) {
  if (Array.isArray(raw)) return raw;
  const keys = raw.keys || [];
  return (raw.runs || []).map((r) => {
    const { t, ...rest } = r;
    return { ...rest, tests: (t || []).map(([k, s, ms, retries, error]) => {
      const [key, file, title, project] = keys[k];
      return { key, file, title, project, status: NAME[s], ms, retries, error };
    }) };
  });
}

export const TYPES = ['Functional', 'Performance', 'Data health'];
export const typeOf = (t) => (t.file === 'performance.spec.js' ? (/well formed|core files|whole catalogue/.test(t.title) ? 'Data health' : 'Performance') : 'Functional');
export const area = (file) => file.replace(/\.spec\.js$/, '').replace(/^./, (c) => c.toUpperCase());
export const secs = (ms) => (ms >= 60000 ? Math.floor(ms / 60000) + 'm ' + Math.round((ms % 60000) / 1000) + 's' : (ms / 1000).toFixed(ms < 10000 ? 1 : 0) + 's');
export const pct = (f) => (f == null ? 'n/a' : Math.round(f * 100) + '%');
export const when = (iso) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// Which tests prove a requirement (matched by file, and optionally by title).
export function testsFor(req, library) {
  const inc = req.title_match && new RegExp(req.title_match, 'i'), exc = req.not_title_match && new RegExp(req.not_title_match, 'i');
  return library.filter((t) => req.files.includes(t.file) && (!inc || inc.test(t.title)) && (!exc || !exc.test(t.title)));
}

// Compare two runs: what broke, what got fixed, what is new or gone, what got much slower.
export function compare(a, b) {
  const ma = new Map(a.tests.map((t) => [t.key, t])), mb = new Map(b.tests.map((t) => [t.key, t]));
  const out = { newFail: [], fixed: [], added: [], removed: [], slower: [] };
  for (const [k, t] of mb) {
    const o = ma.get(k);
    if (!o) { out.added.push({ t }); continue; }
    if (t.status === 'failed' && o.status !== 'failed') out.newFail.push({ t, was: o.status });
    else if (o.status === 'failed' && t.status !== 'failed') out.fixed.push({ t, was: o.status });
    else if (o.ms && t.ms > 500 && t.ms > o.ms * 1.5 && t.status === 'passed') out.slower.push({ t, was: o.ms });
  }
  for (const [k, t] of ma) if (!mb.has(k)) out.removed.push({ t });
  out.slower.sort((x, y) => (y.t.ms - y.was) - (x.t.ms - x.was));
  return out;
}

// The release gate: every rule must hold for "ready". Each rule says why it passed or failed.
export function gate(data) {
  const { latest, library, requirements } = data;
  if (!latest) return { ok: false, rules: [] };
  const cur = library.filter((t) => t.inLatest);
  const failing = cur.filter((t) => t.last.status === 'failed');
  const flaky = cur.filter((t) => t.flaky);
  const perf = cur.filter((t) => typeOf(t) === 'Performance');
  const perfBad = perf.filter((t) => t.last.status !== 'passed');
  const uncovered = requirements.filter((r) => !r.tests.length);
  const reqFail = requirements.filter((r) => r.tests.some((t) => t.last.status === 'failed'));
  const rules = [
    { ok: !failing.length, name: 'No failing tests', detail: failing.length ? failing.length + ' failing' : 'All tests that ran passed' },
    { ok: !flaky.length, name: 'No flaky tests', detail: flaky.length ? flaky.length + ' unreliable' : 'No test has needed a retry or flipped result' },
    { ok: perf.length > 0 && !perfBad.length, name: 'Performance budgets met', detail: !perf.length ? 'No performance tests in the run' : perfBad.length ? perfBad.length + ' budget tests not passing' : perf.length + ' budget tests passing' },
    { ok: !uncovered.length && !reqFail.length, name: 'Every requirement covered and passing', detail: uncovered.length ? uncovered.length + ' requirement(s) have no tests' : reqFail.length ? reqFail.length + ' requirement(s) have a failing test' : requirements.length + ' of ' + requirements.length + ' requirements covered' },
    { ok: latest.skipped / Math.max(latest.total, 1) <= 0.05, name: 'Few skipped tests (5% or fewer)', detail: latest.skipped + ' skipped of ' + latest.total },
    { ok: latest.source === 'ci', name: 'Run came from CI, not a local machine', detail: latest.source === 'ci' ? 'GitHub Actions' : 'Local run, so it is not release evidence' },
  ];
  return { ok: rules.every((r) => r.ok), rules };
}

export async function load() {
  let runs = [], requirements = [];
  try { const r = await fetch('data/runs.json', { cache: 'no-cache' }); if (r.ok) runs = expand(await r.json()); } catch { /* no history yet */ }
  try { const r = await fetch('requirements.json', { cache: 'no-cache' }); if (r.ok) requirements = await r.json(); } catch { /* none */ }
  runs.sort((a, b) => a.time.localeCompare(b.time));

  const byKey = new Map();
  for (const run of runs) {
    for (const t of run.tests) {
      let rec = byKey.get(t.key);
      if (!rec) { rec = { key: t.key, file: t.file, title: t.title, project: t.project, history: [] }; byKey.set(t.key, rec); }
      rec.title = t.title;
      rec.history.push({ runId: run.id, time: run.time, status: t.status, ms: t.ms, error: t.error, retries: t.retries });
    }
  }
  const latestId = runs.length ? runs[runs.length - 1].id : null;
  const library = [...byKey.values()].map((rec) => {
    const last = rec.history[rec.history.length - 1];
    const ran = rec.history.filter((h) => h.status !== 'skipped');
    const passes = ran.filter((h) => h.status === 'passed').length;
    const timed = ran.filter((h) => h.ms);
    // Flaky = it needed a retry, or its result flipped between pass and fail in recent runs.
    const recent = ran.slice(-10).map((h) => (h.status === 'failed' ? 'f' : 'p'));
    const flips = recent.reduce((n, s, i) => n + (i && s !== recent[i - 1] ? 1 : 0), 0);
    return {
      ...rec, last, type: typeOf(rec),
      inLatest: last.runId === latestId,
      passRate: ran.length ? passes / ran.length : null,
      avgMs: timed.length ? timed.reduce((a, h) => a + h.ms, 0) / timed.length : 0,
      flaky: ran.some((h) => h.status === 'flaky') || flips >= 2,
    };
  }).sort((a, b) => a.file.localeCompare(b.file) || a.title.localeCompare(b.title) || a.project.localeCompare(b.project));
  requirements = requirements.map((r) => ({ ...r, tests: testsFor(r, library.filter((t) => t.inLatest)) }));
  return { runs, library, latest: runs[runs.length - 1] || null, requirements };
}
