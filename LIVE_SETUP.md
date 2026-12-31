# PayCollect development database integration

## Current state

The real workspace implementation is in `workspace-live.html` and `workspace-live.js`. It uses Supabase Auth (email/password) and Postgres through the browser client, with an owner-scoped workspace. The fictional account demo remains intact at `workspace.html`.

The PayCollect development Supabase project is now provisioned. The live workspace stays disabled in this public source checkout until its project URL and browser-safe key are configured. A configured development copy of the config file was saved privately to the owner's ChatGPT Library; copy it into this checkout as `supabase-config.js` for local testing. Do not commit private server credentials. No customer messages, payment processing, automatic fees, or AI service calls are included. This is development code, not production-ready or legally cleared.

## Configure the development project

1. **Completed:** free development project `paycollect-dev` was created under the PayCollect organization.
2. **Completed:** the database schema and explicit access grants were applied and checked; all three tables have row-level security enabled.
3. In the project Connect dialog, copy the project URL and publishable key (or legacy anon key) into `supabase-config.js`. Never use the service-role key, secret key, or database password here.
4. **Completed for local testing:** email/password authentication works; `http://localhost:8000/workspace-live.html` is set as the development site URL and exact allowed redirect. Configure a secure hosted URL only when deploying a private test site.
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

## Verified live backend results (2026-12-31)

- SQL transaction with two fictional users verified owner-scoped reads, denied cross-business updates, inserts and deletes, and denied anonymous access; test rows were rolled back.
- Live Supabase REST/Auth smoke test verified real email/password sign-in, workspace creation, invoice insertion/read/update, removal and logout. Temporary user was deleted.
- Anonymous invoice API request received HTTP 401 permission denied.
- Mock frontend tests pass. The mobile Chromium browser tests now also pass for both the sample demo and real workspace, using a test-only transport to the live Supabase API because the test browser environment cannot reach it directly. Verified sign-in, workspace creation, invoice save and reload, reminder draft, mark paid, deletion and sign-out. Temporary QA account removed. Direct browser network access from a deployed origin and confirmation-email delivery remain unverified; the app is not deployed publicly.
- No real customer data, outreach, billing or external AI requests are enabled.

## Browser QA

The Supabase JavaScript SDK (2.121.0) is bundled in `vendor/supabase.js` with the upstream MIT license instead of relying on a runtime CDN. To repeat browser tests, install Python Playwright and its Chromium browser, then run `python browser-demo-test.py`. To test the real workspace, configure the private development config and create a disposable preconfirmed `@example.invalid` test account through the development project dashboard. Supply `PAYCOLLECT_QA_EMAIL` and `PAYCOLLECT_QA_PASSWORD` locally and run `python browser-live-test.py`. Optional `PAYCOLLECT_CHROMIUM` selects a local Chromium executable; optional `PAYCOLLECT_TEST_TRANSPORT=1` forwards requests only to the configured development API through the test process. This transport is test-only and not part of the web application. Remove the temporary user after testing.
