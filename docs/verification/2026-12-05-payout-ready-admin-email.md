# Admin email when payout setup completes

All stores now queue a `Store payouts ready` email and dashboard notification for every admin when the existing server-side Stripe readiness check first records payout readiness. The email names the store, links to its admin page, and distinguishes setup completion from an actual bank payout.

A private database trigger reuses `private.notify_admins` and the existing email outbox. Its event key is per store, so repeated or out-of-order events and account reconnections do not email the same admin again. Existing verified stores are not backfilled. No application redeployment is needed.

Verification on December 5, 2026:

- New SQL regression failed before implementation and passed afterward. It covers two stores, every admin, owner exclusion, duplicate and older events, reconnection, unclaimed/unknown accounts, and browser-role RPC denial.
- All 216 tests passed; TypeScript and targeted test lint passed. Full lint retains the unchanged cart-provider error and 36 existing warnings.
- Sequential correctness, permissions, migration, retry/deduplication, and test review found no actionable defects. No independent-agent or external review was performed, per the repository instruction to run these steps in the main context.
- Live database transaction probe exercised the actual notifier and readiness function and confirmed one queued email per admin with no duplicates. The transaction was rolled back; no test emails were sent.
- Migration `20261205140431` applied and recorded atomically in production. Trigger enabled; anon/authenticated cannot execute the trigger function. Existing readiness record preserved and no historical notifications queued.
- Security advisor comparison found no new findings.

Delivery uses the existing production email worker. No inbox delivery was tested. Rollback, if needed: drop trigger `store_payouts_ready_admin_notify` on `public.store_payout_readiness`, then drop function `private.notify_store_payouts_ready()`; preserve readiness and existing notification/outbox records.
