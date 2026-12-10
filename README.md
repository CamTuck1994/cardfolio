# Centring checker

**Live demo: https://camtuck1994.github.io/centring-checker/**

A browser tool for measuring the centring of trading cards and checking it against grading company limits.

## What it does

- Upload a front and back photo of a card, or use the built-in sample cards.
- Drag guides onto the card's outer edges and its printed border.
- See left/right and top/bottom ratios for both sides.
- Guides turn green where centring is within the chosen grade (for example PSA 10) and red where it is not.
- See what centring allows at PSA, BGS, CGC, SGC, TAG and ACE.

Photos stay in your browser. Nothing is uploaded.

## How to use it

Open `index.html` in a browser, or use the hosted version on GitHub Pages.

## Known limitations

- Guides are placed by hand. There is no automatic edge detection yet.
- Angled photos distort the ratios. Shoot straight on from above.
- Only centring is assessed. Corners, edges and surface are not, so a pass is not a grade prediction.
- The grading criteria come from third-party guides, and they disagree in places (ACE and CGC especially). Check each grader's own published standards. Every figure can be edited in the tool.

## Status

Version 1. Built with AI assistance as a learning project. Next steps: a test plan with automated Playwright tests, then a portfolio dashboard.

## Not affiliated

This project is not affiliated with or endorsed by any grading company. Company names are used only to describe compatibility.
