# Customer package tracking

Buyer private-link and signed-in order pages and store-owner order details now show sanitized carrier names, tracking numbers, and links for each package. Labels are distinguished from shipped and delivered packages. Raw supplier IDs, costs, and errors remain server-only.

The reconciliation job saves package details atomically with status and revision. Package changes also increment the revision, including tracking arriving after shipping; the database trigger creates history, dashboard notifications, and recipient-deduplicated emails. Unchanged polling does not send duplicate alerts. Existing email outbox retries and supersession behavior remain in effect.

Verification: 237 tests passed; TypeScript, scoped ESLint, production build and diff checks passed. SQL integration tests cover multiple packages in email, tracking-only transitions, unchanged polling, deduplication and private-table restrictions. URL/projection tests cover unsafe URLs and supplier-field removal. Local owner rendering at desktop and 390px mobile showed working carrier hrefs without horizontal overflow. The live buyer page shows the pending-tracking message; production reconciliation returned HTTP 200, checked one order. Sunday Sauce remains preparing with no package tracking available. No synthetic shipping email was sent to real recipients.

Security advisors are unchanged from the pre-migration baseline. Migration adds service-only tracking JSON and history event type, and updates existing restricted trigger functions. No new public data permissions.
