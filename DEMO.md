# Business-account demo

Open `workspace.html` in a browser with `style.css` and `workspace-demo.js` beside it, preferably using a development server (`python -m http.server 8000`, then open `http://localhost:8000/workspace.html`). Choose either fictional business, add a fictional invoice and switch businesses to verify separate records. Run `node test-demo.cjs` to exercise the demo logic.

This is simulated account selection, not real sign-in. The separate storage keys demonstrate account-specific UI behavior; they do not provide security, and there is no live server connection. Do not enter real customer details. Nothing is sent, billed, or collected. The original `index.html` remains unchanged.

Next milestone: create a Supabase development project and apply the existing schema; wire real Auth and database access, then test with two actual test accounts and verify Row Level Security denies cross-business reads/writes. Only use a publishable key in browser code. Pricing remains undecided; legal review is deferred until before live customer communications or fees.
