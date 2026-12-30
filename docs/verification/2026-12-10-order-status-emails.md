# Order status emails

All stores now queue buyer, owner and admin emails when orders enter fulfillment,
recover from a fulfillment failure, or receive shipment/tracking updates. Recipient
addresses are normalized and deduplicated across roles; guest buyers do not need
an account. Each recipient gets a separate message. Dashboard links are included
only for owners/admins; messages contain no payment credentials or shipping address.

The database trigger creates a durable outbox in the same transaction as the order
update. The service-only email worker runs every minute, uses stable Resend
idempotency keys, records provider IDs, and retries with backoff. Ambiguous sends
expire before Resend's 24-hour idempotency window. Obsolete fulfillment messages are
skipped after failure, refund or shipment. Shipment wording allows split shipments;
a changed tracking reference creates a new event, while duplicate webhooks do not.

Security: RLS enabled, no anonymous/authenticated table or queue-RPC access. Recipient
lookup runs in a restricted private-schema function because service_role cannot read
auth.users directly. The cron endpoint requires the cron secret. No new security
advisor findings after migration.

Verification: 227 tests passed before adding the cron authentication test, then both
order-email database/auth tests passed. Delivery tests cover retries and stable
payload/idempotency keys for all three queue types. TypeScript, scoped ESLint and
whitespace checks passed. Database tests cover distinct guest/owner/admin addresses,
owner=buyer deduplication, multiple stores, repeated events, failure/recovery,
tracking changes, leases, retry expiry and denied customer access. Production
service-role enqueue/replay succeeded.

Sunday Sauce order 2765a27f-0b59-4e56-9a88-85821aa0a79a was deliberately backfilled
with a recovery event after checking Printful order 194355549 was pending with six
units. Two messages cover all three roles: owner/buyer share an address, plus admin.
Subject: Order update: fulfillment issue resolved — Sunday Sauce Podcast.

Released as production deployment `dpl_HBxC4cEN2jPbXMUsSfaFdwCgWCoq`.
Both recovery messages were accepted by Resend and marked sent at 12:27 PM ET
on December 10, 2026. Provider IDs: `01a260fe-cc4e-73db-bd4c-58891c86bb0d`
and `01a260fe-ce07-70c8-a377-57d1077fdcab`. Provider acceptance does not prove
inbox placement or that a recipient opened the email. Live worker returned 401
without credentials and 200/sent:0 on an authorized replay after sending; no
duplicate messages. New cron is scheduled every minute.
