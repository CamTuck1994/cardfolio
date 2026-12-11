// Live prices for raw cards you add: Cardmarket (EUR) or, if that is missing, TCGplayer (USD), converted to pounds.
// These are market guide prices (trend or market price), NOT eBay sold prices, and not UK-only.
// Graded cards have no price here, so they keep the price you enter.
import { getPricing } from './cards.js';
import { catalogPrice } from './catalogPrices.js';
import { getHoldings, updateHolding } from './store.js';

const HOUR = 3600e3;
export const PRICE_TTL = 6 * HOUR;
const FX_TTL = 12 * HOUR;
const FX_KEY = 'cardfolio.fx.v1';
const STATUS_KEY = 'cardfolio.livestatus.v1';
const FX_URL = (from) => 'https://api.frankfurter.dev/v2/rate/' + from + '/gbp';

const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || null; } catch (e) { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } };
export const getStatus = () => read(STATUS_KEY);
const setStatus = (ok, msg) => write(STATUS_KEY, { at: Date.now(), ok, msg });

async function rate(from) {
  const c = read(FX_KEY) || {};
  if (c[from] && Date.now() - c[from].at < FX_TTL) return c[from].rate;
  const r = await fetch(FX_URL(from));
  if (!r.ok) throw new Error('exchange rate service error ' + r.status);
  const j = await r.json();
  const n = Number(j && j.rate);
  if (!(n > 0 && n < 10)) throw new Error('exchange rate service gave an unexpected answer');
  c[from] = { rate: n, at: Date.now() };
  write(FX_KEY, c);
  return n;
}

const num = (v) => (typeof v === 'number' && v > 0 ? v : null);
// Cardmarket "trend" is its own fair-value guide; holo prices are used when a card has no non-holo price.
export function pickCardmarket(cm) {
  if (!cm) return null;
  for (const k of ['trend', 'trend-holo', 'avg30', 'avg30-holo', 'avg', 'avg-holo', 'low', 'low-holo']) if (num(cm[k])) return { value: cm[k], field: k };
  return null;
}
export function pickTcgplayer(tp) {
  if (!tp) return null;
  for (const v of ['normal', 'holofoil', 'reverse-holofoil', 'unlimited', 'unlimited-holofoil', '1st-edition', '1st-edition-holofoil', 'reverse']) {
    const o = tp[v];
    if (o && (num(o.marketPrice) || num(o.midPrice))) return { value: num(o.marketPrice) || o.midPrice, field: v };
  }
  return null;
}

const eligible = (h, force) => !h.sample && !h.manual && h.kind === 'raw' && h.dbId &&
  (force || !h.live || Date.now() - h.live.at > PRICE_TTL);

// Cards without a link to the English card database (Japanese cards, sealed products, other games) but matched in the catalogue.
const eligibleCatalog = (h, force) => !h.sample && !h.manual && (h.kind === 'raw' || h.kind === 'sealed') && !h.dbId && Number.isInteger(h.tcgp) &&
  (force || !h.live || Date.now() - h.live.at > PRICE_TTL);

let running = false, pending = null;
export async function refreshPrices(onChange, force) {
  if (running) { pending = { onChange, force }; return; }
  const todo = getHoldings().filter((h) => eligible(h, force));
  const todo2 = getHoldings().filter((h) => eligibleCatalog(h, force));
  if (!todo.length && !todo2.length) return;
  running = true;
  let failed = 0, found = 0;
  try {
    for (const h of todo.slice()) {
      try {
        const p = await getPricing(h.dbId);
        const cm = pickCardmarket(p.cardmarket);
        const tp = cm ? null : pickTcgplayer(p.tcgplayer);
        if (!cm && !tp) { updateHolding(h.id, { live: { none: true, at: Date.now() } }); continue; }
        const from = cm ? 'eur' : 'usd';
        const gbp = (cm || tp).value * (await rate(from));
        const day = new Date().toISOString().slice(0, 10);
        const hist = (h.history || []).filter((x) => x.d !== day).concat({ d: day, gbp: Math.round(gbp * 100) / 100 }).slice(-400);
        updateHolding(h.id, {
          live: { gbp: Math.round(gbp * 100) / 100, src: cm ? 'Cardmarket' : 'TCGplayer', field: (cm || tp).field, orig: (cm || tp).value, cur: from.toUpperCase(), at: Date.now() },
          history: hist
        });
        found++; onChange();
      } catch (e) { failed++; }
    }
    for (const h of todo2.slice()) {
      try {
        const p = await catalogPrice(h);
        if (!p) { updateHolding(h.id, { live: { none: true, at: Date.now() } }); continue; }
        const gbp = Math.round(p.usd * (await rate('usd')) * 100) / 100;
        const day = new Date().toISOString().slice(0, 10);
        const hist = (h.history || []).filter((x) => x.d !== day).concat({ d: day, gbp }).slice(-400);
        updateHolding(h.id, { live: { gbp, src: 'TCGplayer', field: p.sub, orig: p.usd, cur: 'USD', at: Date.now() }, history: hist });
        found++; onChange();
      } catch (e) { failed++; }
    }
    if (failed && !found) setStatus(false, 'Could not reach the price services. Try again later.');
    else setStatus(true, found + (found === 1 ? ' card' : ' cards') + ' updated' + (failed ? ', ' + failed + ' could not be reached' : '') + '.');
  } finally {
    running = false;
    if (pending) { const q = pending; pending = null; refreshPrices(q.onChange, q.force); }
  }
}
