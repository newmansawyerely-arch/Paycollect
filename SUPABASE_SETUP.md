# Supabase setup for PayCollect

This guide is for the first development database. Do not use real customer information yet.

## 1. Create the project

1. Open https://supabase.com/dashboard and sign in or create an account.
2. Create a new project named `paycollect-dev`.
3. Choose a strong database password and store it in your own password manager. Do not send it in chat or commit it to GitHub.
4. Wait for the project to finish provisioning.

## 2. Create the database tables

1. In the Supabase project, open **SQL Editor**.
2. Open `supabase/schema.sql` in this repository.
3. Copy the complete SQL into a new SQL Editor query.
4. Run it and confirm the tables were created.

The schema enables Row Level Security and scopes business, invoice, and reminder-draft rows to the signed-in owner. It is an initial development schema, not a production security audit.

## 3. Get the browser connection values

In Supabase, open **Project Settings → API** (the exact menu wording may change). Copy:
- Project URL
- The publishable key (or legacy anon/public key, if that is what the project displays)

These are intended for browser use when Row Level Security is correctly configured. Never expose the database password, service-role key, or secret key in browser code, GitHub, or chat.

## 4. Stop here and verify before connecting

The current PayCollect page still stores invoices in the browser's local storage. It is not connected to Supabase yet.

The next code change will add sign-up/sign-in, create a business workspace, and move invoice reads/writes to Supabase. We need the Project URL and publishable/anon key to configure that connection.

## Important product and legal boundary

The initial app is for organizing invoices and drafting owner-reviewed messages. It does not send collection messages, negotiate debts, accept payments, or charge a success fee.

The proposed commercial model remains **$40 per invoice only after the business receives full payment**, with no monthly subscription. Do not launch or automate debt-related outreach under that model until the exact service and fee arrangement have been reviewed for applicable law. Ohio Revised Code 1319.12 defines a collection agency to include a person who, for compensation that may be contingent, offers services to collect a debt owed to another: https://codes.ohio.gov/ohio-revised-code/section-1319.12
