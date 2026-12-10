# Cardfolio (working name)

A trading card app: track a collection's value, estimate market prices, and check whether a card's centring fits each grading company's published limits.

**Live demo:** https://camtuck1994.github.io/centring-checker/

## What works now
- **Dashboard** – collection value, amount paid, raw vs graded split, a value chart with 1M/3M/6M/1Y ranges and a table view.
- **Portfolio** – raw cards grouped by condition, graded cards grouped by grader and grade. Add, view and remove cards.
- **Grade** – centring checker with draggable guides, green/red per grader (PSA, BGS, CGC, SGC, TAG, ACE), editable criteria.
- **Settings** – theme, CSV export, remove sample data, delete everything.

## Not built yet
- **Scan** – photo recognition and pricing.
- **Live prices** – prices are made-up sample data. All price access goes through `js/prices.js`, so a real source can be swapped in.
- **Card search with official images**, accounts/sign-up, UK-only filtering.

## Notes
- No build step: static HTML, CSS and ES modules. Data is stored in your browser (localStorage); photos never leave it.
- Grading criteria come from third-party sources that disagree; check the links on the Grade page and edit values as needed.
- Not affiliated with any grading company or card publisher. "Cardfolio" is a working name and needs checking before launch.

## Run locally
`python3 -m http.server 8123` then open http://localhost:8123
