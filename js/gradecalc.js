// "Grade or don't": is sending a raw card to be graded worth it? Pure maths, so it can be tested on its own.
// outcomes: [{ label, p (0-100, your estimate of the chance), price (what a slab at that grade sells for, in pounds) }]
// cost: grading fee plus postage and insurance, in pounds. raw: what the card is worth ungraded today.
export function gradeDecision({ raw, cost, outcomes }) {
  const rows = outcomes.map((o) => ({ ...o, p: Number(o.p) || 0, price: Number(o.price) || 0 }));
  const chance = rows.reduce((a, r) => a + r.p, 0);
  if (!(raw >= 0) || !(cost >= 0) || chance <= 0) return { ok: false, reason: 'Fill in the prices and your estimate of each grade.' };
  if (chance > 100.0001) return { ok: false, reason: 'Your chances add up to ' + Math.round(chance) + '%. They must add up to 100% or less.' };
  if (rows.some((r) => r.p < 0 || r.price < 0)) return { ok: false, reason: 'Chances and prices cannot be negative.' };
  const slab = rows.reduce((a, r) => a + (r.p / 100) * r.price, 0);
  // Any chance not accounted for is treated as the card coming back worth its raw price.
  const spare = (100 - chance) / 100;
  const expected = slab + spare * raw;
  const net = expected - cost - raw;
  const perGrade = rows.map((r) => ({ label: r.label, p: r.p, profit: r.price - cost - raw }));
  const best = Math.max(...perGrade.map((r) => r.profit));
  // The chance of the best grade you would need (all other chances set to the lowest outcome) to break even.
  const lowest = rows.reduce((m, r) => (r.price < m.price ? r : m), rows[0]);
  const top = rows.reduce((m, r) => (r.price > m.price ? r : m), rows[0]);
  let breakEven = null;
  if (top.price > lowest.price) { const q = (raw + cost - lowest.price) / (top.price - lowest.price); if (q <= 1) breakEven = Math.max(q, 0) * 100; }
  return { ok: true, expected, net, perGrade, best, breakEven, topLabel: top.label, verdict: net > 0 ? 'grade' : 'sell raw', chance };
}
