# PayCollect development database integration

## Current state

The real workspace implementation is in `workspace-live.html` and `workspace-live.js`. It uses Supabase Auth (email/password) and Postgres through the browser client, with an owner-scoped workspace. The fictional account demo remains intact at `workspace.html`.

The live workspace deliberately stays disabled until its project URL and browser-safe key are configured. No customer messages, payment processing, automatic fees, or AI service calls are included. This is development code, not production-ready or legally cleared.

## Configure the development project

1. Create a free development project named paycollect-dev in the Supabase dashboard.
2. In SQL Editor, run `supabase/schema.sql`, then `supabase/development-access.sql`.
3. In the project Connect dialog, copy the project URL and publishable key (or legacy anon key) into `supabase-config.js`. Never use the service-role key, secret key, or database password here.
4. Enable email/password Auth, retain confirmation requirements, and configure the development site's exact URL in the Auth URL Configuration redirect allowlist.
5. Serve the files via a local development server (e.g. `python -m http.server 8000`), then open `http://localhost:8000/workspace-live.html`. Set that exact page URL as an allowed redirect if testing email confirmations locally. Use HTTPS for remote testing.

## Validation before real customer information

- Register two fictional development accounts with email inboxes that the tester controls.
- Create a uniquely named workspace in each account.
- On account A, insert a fictional invoice; sign out and sign in to account B. Verify the invoice never appears.
- Repeat the check in both directions after refreshing the browser; confirm edits and deletion affect only that account.
- With account B's authenticated session, attempt direct API reads, updates, and deletion by account A's known invoice ID; verify they return no records and do not affect account A. Attempt inserting an invoice using account A's business ID; verify rejection.
- Verify an anonymous browser client cannot read or write any of the three tables.
- Check expired sessions, confirmation redirects, invalid passwords, password reset requirements, and browser rendering.
- Do not import actual customer data until the real database controls have been tested and reviewed.

Run `node test-live.cjs` to exercise the UI against a mocked Supabase client, and `node test-demo.cjs` for the simulated accounts. These do not replace real database or browser tests.
