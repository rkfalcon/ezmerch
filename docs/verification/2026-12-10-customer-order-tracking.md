# Owner and buyer order tracking

Owners have a status-only store Orders page and ownership-checked detail route.
Buyers have My orders, matched against the verified account email, plus private
unguessable tracking links in future status emails for guest checkout. The public
tracking page returns only store name, order reference, friendly status and history;
it never returns customer email/address, supplier IDs/errors/costs, payment IDs or
supplier tracking links. Tokens are UUIDv4 bearer links, server-only in the database,
noindex/nofollow and no-referrer. Invalid links return 404. Do not publish tokens.

Status changes create durable history, deduplicated email jobs and in-app alerts
for the buyer's verified account, store owner and admins. A single address covering
multiple roles gets one email. Checked timestamps do not create alerts. Obsolete
queued messages are skipped; existing provider retry/idempotency limits remain.
No historical email blast was performed during backfill. Existing accounts can
access current orders immediately; guest links appear in subsequent status emails.

A cron reconciles up to 15 active orders every five minutes, oldest checks first.
It maps supplier states to received/preparing/being made/on hold/partial shipment/
shipped/delivered/needs attention/canceled/refunded without exposing supplier data.
Refunds are preserved. Shipment webhooks alone do not assert that all packages
shipped: reconciliation checks aggregate shipment state. Optimistic revision checks
prevent a stale poll from overwriting a concurrent refund/status transition.
Supplier failures preserve the last known state and display a generic warning.
Pages refresh every minute while visible; explicit refresh reads stored status.

Privacy is enforced below the UI: authenticated users cannot SELECT raw supplier,
error, payment or sync-variant fields from orders/order_items. Existing safe-column
RLS remains. Admin pages and Stripe references use the server client after admin
checks. Owner/customer pages authorize before selecting their restricted DTOs.
Refund issuance is now admin-only; owners have visibility and alerts, not payment
actions. Existing owner earnings and onboarding flows remain available.

Verification:
- 234 tests passed, TypeScript and scoped ESLint passed.
- Database tests cover private fields/tokens/RPC permissions, history, replay,
  recovery, recipient deduplication and superseded alerts.
- Mapping tests cover refunds, production, unknown states and split/delivered
  shipments. Buyer tests reject unverified addresses and escape wildcard literals.
- Production column privileges verified: supplier/payment/error columns denied;
  public tracking table denied to ordinary authenticated accounts.
- Security advisor findings unchanged.
- Anonymous live tracking request returned 200 and friendly status, with no
  Printful name, supplier order ID/cost or customer email in HTML/RSC response.
  Invalid token returned 404. Live authenticated cron returned 200/checked:1.
- Deployment dpl_XbRvm9dRR8DM6Z7b2nrWjMh3HAGQ promoted. Sunday Sauce remains
  preparing (revision 1); backfill did not manufacture a status change or email.

Rollback requires keeping the new restricted-column-aware admin reads; old admin
SELECT * pages are incompatible with the stricter database permissions.
