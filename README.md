# PayCollect

An early, owner-controlled invoice follow-up prototype for small businesses.

## Current features
- Add and view invoices.
- Track outstanding balances and overdue invoices.
- Mark invoices paid or unpaid.
- Draft a polite payment reminder for the business owner to review and copy.

## Run it
Open `index.html` in a browser, or enable GitHub Pages for the repository and publish from the `main` branch root.

## Important limitations
- This is a front-end prototype, not a production service.
- Invoice data is stored in browser local storage on the current device. There is no account system, shared database, backup, or encryption layer.
- It does not connect to QuickBooks, Stripe, email, or SMS.
- It does not send customer messages or collect payments.
- Do not enter sensitive customer, banking, or payment information.
- Before adding automated debt-related communications, obtain a legal review of the exact workflow and applicable federal and state requirements.

## Planned next steps
1. Validate the workflow with a few business owners using sample data.
2. Design secure authentication and a server-side database.
3. Add an accounting integration only after permissions and data handling are designed.
4. Add owner-controlled communication approval and audit logs.
5. Review legal and messaging compliance before enabling external communications.
