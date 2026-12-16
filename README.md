# Cardfolio

[![Tests](https://github.com/CamTuck1994/cardfolio/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/CamTuck1994/cardfolio/actions/workflows/tests.yml?query=branch%3Amain)

A trading card app for Pokémon collectors: track what your collection is worth, see real card images, and check whether a card's centring fits each grading company's published limits.

**Live demo:** https://camtuck1994.github.io/cardfolio/
**Test dashboard:** https://camtuck1994.github.io/cardfolio/qa/

> Cardfolio is a working name and needs checking before any public launch. Prices are currently **sample data**, not real market prices.

## What works now
- **Dashboard** – market value, amount paid, raw vs graded split, a value chart (1M / 3M / 6M / 1Y, with a table view) and the biggest moves. Shown as stacked sheets that slide over each other as you scroll.
- **Welcome tour** (`#/welcome`, linked from the sidebar) – a layered, scrolling introduction to the app.
- **Portfolio** – raw cards grouped by condition, graded cards grouped by grader and grade.
  - Search the free [TCGdex](https://tcgdex.dev) card database to add a card with its real image, set and number, or add one by hand.
  - Cards you already hold get their real image looked up automatically. A match is only accepted when the set or card count agrees; otherwise placeholder art stays.
  - Attach your own scan or photo to any card. It is resized and kept only in your browser.
- **Grade** – centring checker with draggable guides, green or red per grader (PSA, BGS, CGC, SGC, TAG, ACE) and editable criteria with source links.
- **Settings** – light or dark theme, CSV export, remove sample cards, delete everything.

## Not built yet
- **Live prices** – all price access goes through `js/prices.js`, so a real source can be swapped in. UK-only filtering needs a paid data source.
- **Scan** – photo recognition and automatic pricing.
- **Grade estimate beyond centring** – corners, edges and surface.
- Accounts and sign-up, a privacy policy and terms.
- Card image licensing: TCGdex's docs don't state image terms, so check before launch.

## Design
The "Izakaya Sign" look (night-time Japan city): black by default with a light option, sharp corners, neon-cyan accent with a red katakana sign stamp, Inter throughout. Green and red are reserved for gains and losses. The layered-sheet scrolling (`js/layers.js`) uses CSS `position: sticky` plus a small script for the depth effect, and switches off for people who ask their device to reduce motion.

## How it is built
Static HTML, CSS and ES modules with no build step, hosted on GitHub Pages. Your cards and scans are stored in your browser (localStorage and IndexedDB) and are never uploaded.

Grading criteria come from third-party sources that disagree. Check the links on the Grade page and edit the figures if needed.

Not affiliated with any grading company or card publisher.

## Automated tests
Over 350 Playwright checks run at desktop and phone sizes (`tests/`). They cover:
- every page loads with no console errors and nothing scrolls sideways
- charts, tooltips, time ranges and the table view
- adding, sorting, removing and reloading cards, including a card named with HTML being shown as plain text
- card search, automatic images, wrong-set matches being rejected, and the card database being unreachable
- adding, replacing and removing your own scans
- the stacked-sheet scrolling, including reduced motion and short screens
- centring guides by mouse and keyboard
- live guide prices: pounds conversion, condition adjustments, own-price override, graded and sample cards left alone, price services being down
- other card games, sealed products and the game filter
- importing a Collectr-style CSV: pounds conversion, graded and raw rows, skipped rows, sample cards, bad files
- catalogue pictures: Japanese cards, sealed products, strict matching, fallbacks
- performance and data-health budgets (app size, 400-card render time, matching speed, catalogue download counts, catalogue file sanity)
- settings: theme, CSV, delete, condition adjustments, refresh prices

The card database and exchange-rate service are mocked in tests, so they never depend on the network. Tests run on every push through GitHub Actions.

```
npm install
npx playwright install chromium
npm test
```

### Steps, pictures and visual defects
Every test lists its steps in plain English, with a picture of each step. To see them, sign in to GitHub, click the Tests badge at the top of this page, choose the newest run, then **Open the report with pictures**. It is kept for 30 days. To make one on your own computer, run `npm test`, then `npm run report`, and open `test-report.html`.

Every step also checks that no text is cut off, overlapping or off the screen (`tests/visual.js`). If a run on `main` fails, each defect is raised as an issue, once.

When you add a test, write `await step('What you do, and what should happen');` before the lines that do it. The words, picture and visual check follow automatically.

## Test management
`/qa/` is a small test management site: an overview with pass rate and a run-by-run chart, every run with its failures, and a searchable test library with each test's history, pass rate and flaky flag.

Each run on `main` is saved to `qa/data/runs.json` by the workflow. To record a local run: `npm run test:record`, then commit `qa/data/runs.json`.

## Run locally
`python3 -m http.server 8123`, then open http://localhost:8123

## Card catalogue (pictures for Japanese cards, sealed products and other games)
`scripts/build-catalog.js` copies names, numbers and picture ids from TCGCSV (a free copy of TCGplayer's catalogue) into `data/catalog/`.
It runs weekly in GitHub Actions (`.github/workflows/catalog.yml`), checks its own output, and only saves data that passes. The app never calls TCGCSV itself.
See `PROJECT.md` for the full project brief.


## Test management site (`/qa/`)

Recorded automatically by CI after every push. Pages: **Overview** (release gate, trends), **Runs**, **Test library** (filter by area, type, device, status), **Requirements** (what the app must do and which tests prove it, edit `qa/requirements.json`), **Compare** (what broke, was fixed, is new or got slower between two runs) and **Release report** (printable, with CSV download and a sign-off block).

The release gate says "Ready to release" only when: no failing tests, no flaky tests, performance budgets pass, every requirement is covered and passing, 5% or fewer tests are skipped, and the run came from CI. Run history is stored compactly in `qa/data/runs.json` (format v2).

## Installing and offline use

Cardfolio is an installable web app (`manifest.webmanifest`, `icons/`, `sw.js`). The service worker asks the network first and keeps a copy of the app's own files, so you never see a mix of old and new files, and the app still opens offline with your portfolio and last prices. When you add a new file under `js/`, add it to `PRECACHE` in `sw.js` (a test fails if you forget).
