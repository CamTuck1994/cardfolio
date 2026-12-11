// "Since your last visit": what moved in the portfolio since you were last here. Pure functions, tested on their own.
const GAP = 6 * 3600 * 1000;                                  // a new visit starts after 6 hours away

export function snapshot(holdings, price, now) {
  const items = {}; let total = 0;
  for (const h of holdings) { if (h.sample) continue; const v = price(h) * (h.qty || 1); items[h.id] = v; total += v; }
  return { at: now, total, items };
}
// base = what we compare against; cur = how things stood when you last opened the app.
export function rollVisit(visit, snap) {
  if (!visit || !visit.cur) return { base: null, cur: snap };
  if (snap.at - visit.cur.at >= GAP) return { base: visit.cur, cur: snap };
  return { base: visit.base || null, cur: visit.cur };
}
export function changesSince(base, now, holdings) {
  if (!base) return null;
  const rows = holdings.filter((h) => !h.sample && base.items[h.id] != null && now.items[h.id] != null)
    .map((h) => ({ h, change: now.items[h.id] - base.items[h.id], from: base.items[h.id] }))
    .filter((r) => Math.abs(r.change) >= 0.005).sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  const total = now.total - base.total;
  return { since: base.at, total, frac: base.total ? total / base.total : 0, rows, added: holdings.filter((h) => !h.sample && base.items[h.id] == null).length };
}
