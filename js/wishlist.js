// Wishlist prices: the TCGplayer market price for each wanted card, in pounds, compared with your target.
import { getWishlist } from './store.js';
import { load as loadPrices, pickPrice } from './catalogPrices.js';
import { fxRate } from './fx.js';

// Returns [{ w, price (pounds or null), reached }]; price is null when prices could not be loaded.
export async function wishlistStatus() {
  const list = getWishlist(); if (!list.length) return [];
  let rate = null; const files = new Map();
  try { rate = await fxRate('usd'); } catch (e) { /* offline */ }
  for (const slug of new Set(list.map((w) => w.tcgpSlug))) { try { files.set(slug, await loadPrices(slug)); } catch (e) { /* offline */ } }
  return list.map((w) => {
    const f = files.get(w.tcgpSlug), r = f && rate ? pickPrice(f, w.tcgp, '') : null;
    const price = r ? Math.round(r.usd * rate * 100) / 100 : null;
    return { w, price, reached: price != null && w.target > 0 && price <= w.target };
  });
}
