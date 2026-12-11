// The price source. Every view gets prices through this file only.
// To connect real data later, replace priceSeries() and keep its shape:
//   priceSeries(holding) -> array where index d is the price d days ago (0 = today), in pounds.
export const DAYS = 365;

export const source = {
  id: 'mixed',
  name: 'Prices',
  note: 'Sample cards use made-up prices. Raw cards you add from search use live Cardmarket or TCGplayer guide prices, converted to pounds. Graded cards use the price you enter.'
};

// Rough starting adjustments for condition. These are NOT market data: the free price feeds give one
// guide price per card, so lower conditions are estimated from it. Edit them in Settings.
export const CONDITION_DEFAULTS = { NM: 1, LP: 0.85, MP: 0.7, HP: 0.5, DMG: 0.35 };
const CF_KEY = 'cardfolio.condfactors.v1';
export function getConditionFactors() {
  try { return Object.assign({}, CONDITION_DEFAULTS, JSON.parse(localStorage.getItem(CF_KEY)) || {}); } catch (e) { return Object.assign({}, CONDITION_DEFAULTS); }
}
export function setConditionFactors(f) { try { localStorage.setItem(CF_KEY, JSON.stringify(f)); } catch (e) { /* ignore */ } cache.clear(); }
export const conditionFactor = (c) => { const v = getConditionFactors()[c]; return v > 0 ? v : 1; };
export const usesLive = (h) => !h.sample && !h.manual && (h.kind === 'raw' || h.kind === 'sealed') && h.live && !h.live.none && h.live.gbp > 0;
export const effectiveMarket = (h) => (usesLive(h) ? Math.round(h.live.gbp * conditionFactor(h.condition) * 100) / 100 : h.market);

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed) {
  let a = seed;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cache = new Map();
export function priceSeries(h) {
  const live = usesLive(h);
  const key = h.id + '|' + effectiveMarket(h) + '|' + (h.sample ? 1 : 0) + '|' + (live ? (h.history || []).length : 0);
  if (cache.has(key)) return cache.get(key);
  const out = new Array(DAYS + 1);
  if (live) {
    // History is the daily prices this app has recorded. Before the first record it holds at that first price.
    const f = conditionFactor(h.condition);
    const snaps = (h.history || []).slice().sort((a, b) => a.d.localeCompare(b.d));
    const today = new Date(); today.setHours(12, 0, 0, 0);
    for (let d = 0; d <= DAYS; d++) {
      const day = new Date(today.getTime() - d * 86400000).toISOString().slice(0, 10);
      let pick = snaps.length ? snaps[0] : null;
      for (const sn of snaps) { if (sn.d <= day) pick = sn; else break; }
      out[d] = Math.round(((pick ? pick.gbp : h.live.gbp) * f) * 100) / 100;
    }
    out[0] = effectiveMarket(h);
  } else if (!h.sample) {
    // Cards without a live price hold at the price you entered.
    out.fill(h.market);
  } else {
    const r = rng(hash(h.id));
    const drift = (r() - 0.35) * 0.0035;
    const vol = 0.006 + r() * 0.012;
    out[0] = h.market;
    for (let d = 1; d <= DAYS; d++) {
      const step = drift + (r() + r() + r() - 1.5) * vol * 1.6;
      out[d] = Math.max(h.market * 0.25, out[d - 1] / (1 + step));
    }
  }
  cache.set(key, out);
  return out;
}

export const priceNow = (h) => priceSeries(h)[0];

// One row per day from `days` ago to today. A card counts from the day it was bought.
export function portfolioSeries(holdings, days) {
  const rows = [];
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  for (let d = days; d >= 0; d--) {
    let value = 0, cost = 0;
    for (const h of holdings) {
      if (h.paidDaysAgo >= d) {
        value += h.qty * priceSeries(h)[Math.min(d, DAYS)];
        cost += h.qty * h.paid;
      }
    }
    const t = new Date(today.getTime() - d * 86400000);
    rows.push({ t, value, cost });
  }
  return rows;
}
