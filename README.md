# Cardfolio (working name)

A trading card app: track a collection's value, estimate market prices, and check whether a card's centring fits each grading company's published limits.

**Live demo:** https://camtuck1994.github.io/centring-checker/

## What works now
- **Dashboard** – collection value, amount paid, raw vs graded split, a value chart with 1M/3M/6M/1Y ranges and a table view.
- **Portfolio** – raw cards grouped by condition, graded cards grouped by grader and grade. Search the TCGdex card database to add a card with its real image, or add one by hand. Attach your own scan or photo to any card (kept privately in your browser).
- **Grade** – centring checker with draggable guides, green/red per grader (PSA, BGS, CGC, SGC, TAG, ACE), editable criteria.
- **Settings** – theme, CSV export, remove sample data, delete everything.

## Not built yet
- **Scan** – photo recognition and pricing.
- **Live prices** – prices are made-up sample data. All price access goes through `js/prices.js`, so a real source can be swapped in.
- Accounts/sign-up and UK-only filtering.
- Card images come from TCGdex; their licence terms are not stated in the docs I could read, so check before launch.

## Notes
- No build step: static HTML, CSS and ES modules. Data is stored in your browser (localStorage); photos never leave it.
- Grading criteria come from third-party sources that disagree; check the links on the Grade page and edit values as needed.
- Not affiliated with any grading company or card publisher. "Cardfolio" is a working name and needs checking before launch.

## Automated tests
64 Playwright checks run on desktop and phone sizes (`tests/`): every page loads with no console errors, nothing scrolls sideways, charts and tooltips work, cards can be added, sorted, removed and survive a reload, the centring guides move by mouse and keyboard, and settings (theme, CSV, delete) behave. One test checks that a card named with HTML is shown as plain text. They run automatically on every push through GitHub Actions.

```
npm install
npx playwright install chromium
npm test
```

## Test management
Open `/qa/` on the live site (https://camtuck1994.github.io/centring-checker/qa/). It shows an overview with pass rate and a run-by-run chart, every run with its failures, and a searchable test library with each test's history, pass rate and flaky flag.

Each run on `main` is saved to `qa/data/runs.json` by the workflow. To record a local run: `npm run test:record`, then commit `qa/data/runs.json`.

## Run locally
`python3 -m http.server 8123` then open http://localhost:8123
