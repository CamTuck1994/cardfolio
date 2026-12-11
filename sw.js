// Makes Cardfolio work offline and installable.
// Strategy: ask the network first and keep a copy; if the network is unavailable, use the copy. Because the network always
// wins when you are online, you never see a mix of old and new app files. Only this site's own files are handled here:
// prices, exchange rates and card pictures from other sites go straight to the network as before.
const CACHE = 'cardfolio-shell-v1';
const PRECACHE = [
 "./",
 "css/app.css",
 "index.html",
 "js/autoimage.js",
 "js/cardart.js",
 "js/cards.js",
 "js/catalog.js",
 "js/catalogPrices.js",
 "js/changes.js",
 "js/charts.js",
 "js/config.js",
 "js/fx.js",
 "js/gradecalc.js",
 "js/images.js",
 "js/importer.js",
 "js/layers.js",
 "js/livePrices.js",
 "js/main.js",
 "js/photos.js",
 "js/prices.js",
 "js/sample.js",
 "js/setlogos.js",
 "js/store.js",
 "js/theme.js",
 "js/ui.js",
 "js/views/dashboard.js",
 "js/views/grade.js",
 "js/views/portfolio.js",
 "js/views/scan.js",
 "js/views/sets.js",
 "js/views/settings.js",
 "js/views/welcome.js",
 "js/views/wishlist.js",
 "js/wishlist.js",
 "manifest.webmanifest",
 "icons/icon-192.png",
 "icons/icon-512.png"
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(PRECACHE.map((u) => c.add(new Request(u, { cache: 'reload' }))))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (/\/qa\//.test(url.pathname)) return;                       // the test site is not part of the app
  e.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res && res.ok) { const c = await caches.open(CACHE); c.put(req, res.clone()); }
      return res;
    } catch (err) {
      const c = await caches.open(CACHE);
      return (await c.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? await c.match('index.html') : undefined) || Response.error();
    }
  })());
});
