// Holdings live in this browser only (localStorage). Accounts and a database come later.
import { SAMPLE_HOLDINGS } from './sample.js';
import { uid } from './ui.js';
import { removePhotos } from './photos.js';

const KEY = 'cardfolio.v1';

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && Array.isArray(s.holdings)) return s;
    }
  } catch (e) { /* storage unavailable: keep going in memory */ }
  return { holdings: SAMPLE_HOLDINGS.map((h) => Object.assign({}, h, { sample: true })) };
}

let state = load();

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
}

export const getHoldings = () => state.holdings;
export const getHolding = (id) => state.holdings.find((h) => h.id === id);
export const hasSample = () => state.holdings.some((h) => h.sample);

export function addHolding(h) {
  const item = Object.assign({ id: uid(), sample: false }, h);
  state.holdings.push(item);
  save();
  return item;
}
export function updateHolding(id, patch) {
  const h = state.holdings.find((x) => x.id === id);
  if (!h) return;
  Object.assign(h, patch);
  save();
}
export function removeHolding(id) {
  state.holdings = state.holdings.filter((h) => h.id !== id);
  save();
  removePhotos([id]);
}
export function removeSample() {
  removePhotos(state.holdings.filter((h) => h.sample).map((h) => h.id));
  state.holdings = state.holdings.filter((h) => !h.sample);
  save();
}
export function restoreSample() {
  removeSample();
  state.holdings = SAMPLE_HOLDINGS.map((h) => Object.assign({}, h, { sample: true })).concat(state.holdings);
  save();
}
export function clearAll() {
  removePhotos(state.holdings.map((h) => h.id));
  state.holdings = [];
  save();
}

// Wishlist: cards you want, with the price you would pay.
export const getWishlist = () => state.wishlist || [];
export function addWish(w) {
  state.wishlist = state.wishlist || [];
  if (state.wishlist.some((x) => x.tcgp === w.tcgp && x.tcgpSlug === w.tcgpSlug)) return null;       // already on the list
  const item = Object.assign({ id: uid(), added: Date.now(), target: null }, w);
  state.wishlist.push(item); save(); return item;
}
export function updateWish(id, patch) { const w = (state.wishlist || []).find((x) => x.id === id); if (w) { Object.assign(w, patch); save(); } }
export function removeWish(id) { state.wishlist = (state.wishlist || []).filter((x) => x.id !== id); save(); }

// What the portfolio looked like at your previous visits, for the "since your last visit" summary.
export const getVisit = () => state.visit || null;
export function setVisit(v) { state.visit = v; save(); }
