import { initTheme } from './theme.js';
import { APP_NAME } from './config.js';
import dashboard from './views/dashboard.js';
import portfolio from './views/portfolio.js';
import scan from './views/scan.js';
import grade from './views/grade.js';
import sets from './views/sets.js';
import wishlist from './views/wishlist.js';
import settings from './views/settings.js';
import welcome from './views/welcome.js';

import { photosReady } from './photos.js';

initTheme();

const routes = {
  dashboard: { view: dashboard, title: 'Dashboard' },
  portfolio: { view: portfolio, title: 'Portfolio' },
  scan: { view: scan, title: 'Scan a card' },
  sets: { view: sets, title: 'Sets' },
  wishlist: { view: wishlist, title: 'Wishlist' },
  grade: { view: grade, title: 'Grade estimate' },
  settings: { view: settings, title: 'Settings' },
  welcome: { view: welcome, title: 'Welcome' }
};

const outlet = document.getElementById('view');
let cleanup = null;

function route() {
  const name = (location.hash.replace(/^#\/?/, '') || 'dashboard').split('?')[0];
  const r = routes[name] || routes.dashboard;
  const key = routes[name] ? name : 'dashboard';
  if (cleanup) { cleanup(); cleanup = null; }
  outlet.textContent = '';
  try {
    const out = r.view(outlet);
    cleanup = typeof out === 'function' ? out : null;
  } catch (err) {
    console.error(err);
    const p = document.createElement('p');
    p.textContent = 'This page failed to load. Reload the page, and if it happens again, tell the developer which page it was.';
    outlet.append(p);
  }
  document.title = r.title + ' – ' + APP_NAME;
  document.querySelectorAll('.nav a.link').forEach((a) => {
    if (a.getAttribute('href') === '#/' + key) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
}

// Wait briefly for saved scans to load so cards show them on first paint.
window.addEventListener('hashchange', route);
Promise.race([photosReady, new Promise((r) => setTimeout(r, 1500))]).then(route, route);

// Offline use and installing. A failure here must never affect the app, so it is all optional.
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.__installPrompt = e; window.dispatchEvent(new Event('cardfolio-installable')); });
if ('serviceWorker' in navigator) window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { /* not available here */ }); });
