# Cardfolio: project brief

Paste this into a new Claude Project or chat to pick up where we left off.

**What it is.** A trading-card portfolio app (desktop and phone) built by CamTuck1994, a QA engineer learning to build with AI.
Repo: https://github.com/CamTuck1994/cardfolio. Live: https://camtuck1994.github.io/cardfolio/. Test dashboard: /qa/.

**How it is built.** Static site, no build step: vanilla ES modules, hash routing, hosted on GitHub Pages. Data lives in the browser
(localStorage for cards, IndexedDB for scans). No accounts or server yet. Playwright tests run in GitHub Actions on every push.
Look: "Izakaya Sign" night-city theme (black, sharp corners, neon cyan, red katakana stamps), Inter font.

**Rules that must stay true**
- Prices are market GUIDE prices (Cardmarket in EUR or TCGplayer in USD, converted to GBP). They are NOT eBay last-sold prices and NOT UK-only.
  Live prices work for English Pokémon only. Graded, Japanese, sealed and other-game cards use the price the user enters or imports.
- Condition prices are estimates from editable multipliers, not market data.
- A wrong card picture is worse than a placeholder: image matching must be strict.
- Never put employer or confidential material in the repo. Check the employment contract for side-project clauses.

**Data sources (all free)**
- TCGdex: English Pokémon search, high-res images, guide prices. Called from the browser.
- Frankfurter: exchange rates.
- TCGCSV (free copy of TCGplayer's catalogue): names, numbers and picture ids for Japanese Pokémon, sealed products and other games.
  NOT called from the browser (their rules forbid it). `scripts/build-catalog.js` runs weekly in `.github/workflows/catalog.yml` and saves
  compact files to `data/catalog/`; the app reads those. Pictures load from TCGplayer's image servers (licensing unstated: a risk to review before launch).

**Quality rules.** Every change runs the full Playwright suite (desktop and phone). `tests/performance.spec.js` holds the performance and
data-health budgets (app size, render time with 400 cards, matching speed, catalogue download counts, catalogue file sanity). Do not loosen a budget to make a test pass.

**Done so far.** Dashboard, portfolio (raw, graded, sealed, several games), CSV import (built for Collectr exports), live guide prices,
card search, own scans, centring/grade tool, test management site, catalogue-based pictures.

**Next ideas (agreed order).** Set completion grid, "grade or don't" calculator, sign-up and sync (needs privacy policy and UK data-protection duties),
price alerts, installable app. Open questions: Japanese prices and graded prices (no free source yet), eBay UK sold data (paid or licensed),
Magic and Yu-Gi-Oh! pictures (catalogue not built yet), domain and trade-mark check for the name "Cardfolio".
