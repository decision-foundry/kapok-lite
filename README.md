# KAPOK Lite

A privacy-first budgeting workbook that runs entirely in the browser as one HTML file. "Feels like a spreadsheet. Works like an app."

Six sheets: Overview, Transactions, Bills, Budget, Year, Goals. Data stays in `localStorage`; JSON backup/restore and CSV export are built in. No network requests.

## Files

- `index.html` — copy of the current build, at the repo root so Cloudflare Pages can serve it (run `python3 build.py && cp dist/kapok-lite-ui-v2.html index.html` after changes).
- `dist/kapok-lite-ui-v2.html` — current build (redesigned interface, DM Sans embedded).
- `dist/kapok-lite.html` — original v1 interface, kept for reference.
- `src/` — sources: `engine.js` (calculation engine), `app-core.js` / `views.js` / `dialogs.js` (UI), `style.css`, `fonts.css`, `shell.html`, `demo.js`, `starter.js`.

## Build and test

```
python3 build.py                 # writes dist/kapok-lite-ui-v2.html
node test/engine.test.js         # engine tests
python3 test/ui.py               # browser checks (Playwright + Chrome)
python3 test/v2.py               # redesign, accessibility and contrast checks
```
