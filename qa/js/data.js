// Loads the run history and works out everything the pages show.
export async function load() {
  let runs = [];
  try {
    const r = await fetch('data/runs.json', { cache: 'no-cache' });
    if (r.ok) runs = await r.json();
  } catch { /* no history yet */ }
  runs.sort((a, b) => a.time.localeCompare(b.time));

  // One record per test across all runs.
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
    return {
      ...rec, last,
      inLatest: last.runId === latestId,
      passRate: ran.length ? passes / ran.length : null,
      avgMs: timed.length ? timed.reduce((a, h) => a + h.ms, 0) / timed.length : 0,
      flaky: ran.some((h) => h.status === 'flaky') || (passes > 0 && passes < ran.length),
    };
  }).sort((a, b) => a.file.localeCompare(b.file) || a.title.localeCompare(b.title) || a.project.localeCompare(b.project));
  return { runs, library, latest: runs[runs.length - 1] || null };
}

export const area = (file) => file.replace(/\.spec\.js$/, '').replace(/^./, (c) => c.toUpperCase());
export const secs = (ms) => (ms >= 60000 ? Math.floor(ms / 60000) + 'm ' + Math.round((ms % 60000) / 1000) + 's' : (ms / 1000).toFixed(ms < 10000 ? 1 : 0) + 's');
export const pct = (f) => (f == null ? 'n/a' : Math.round(f * 100) + '%');
export const when = (iso) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
