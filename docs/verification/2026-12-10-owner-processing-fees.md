# Owner-paid processing fees for future orders

New checkout PaymentIntents use `owner-margin-70-30-owner-fees-v2`. Existing PaymentIntents and ledger rows retain v1, including delayed webhook deliveries. The v1 recording RPC remains available during rollout. The additive migration does not rewrite historical earnings or transfers.

For v2 the payout worker reads the actual Stripe balance transaction fee before transferring. Missing fees defer transfer through the existing retry schedule. Refund balance transaction fee adjustments are included, and refunded merchandise shares remain proportional. The transfer is the remaining gross share less fees, floored at zero; any unpaid fee balance is recorded and reported to the owner and administrator for review. No automatic bank debit or cross-order debt collection is introduced. Transfer/reversal idempotency remains in place.

Owner and admin pages show gross share, processing fees and net earnings; fee-pending orders are not presented as reconciled platform profit. Buyer views do not receive owner earnings or supplier costs. Public seller policy is at /terms, linked from the homepage, onboarding and earnings pages. Product estimates explicitly exclude processing fees. Existing store acceptance records are not rewritten.

## Verification

- Regression test first failed because fee allocation did not exist, then passed after implementation.
- 251 tests passed, including actual payout worker execution against PostgreSQL with simulated Stripe: fee unavailable, net transfer, duplicate retry, policy replay preservation, partial/full refund reversals, unpaid fees, and RPC authorization.
- TypeScript, scoped ESLint and production build passed. Existing image and middleware deprecation warnings remain.
- Database security advisors unchanged before/after additive migration.
- Live existing ledger retained v1, owner earnings 4470 cents, transfer 4470 cents, no owner fee deduction.

## Review

Simplification removed duplicate refund-share calculation. Payment flow, authorization, migration compatibility, fee availability, refund accounting and UI null semantics were reviewed sequentially under AGENTS.md's no-subagent instruction. No unresolved blocking findings remain.

Code review: skipped (ce-code-review unavailable). Its independent multi-agent completion pipeline could not produce a receipt under the project's sequential-only instruction; the manual diff review above and integration tests were used instead. No independent peer review is claimed.

## Rollout and recovery

Apply the additive migration before promoting the app. Verify the legacy ledger remains unchanged. New orders can be identified by owner_earnings.policy_version; processing_fee_cents remains null until fees are known. Do not roll the worker back to a pre-v2 implementation after v2 orders exist, because an old worker would transfer gross shares. Recover by a forward fix preserving recorded order policies; pause the earnings cron if necessary while investigating. Retain the added columns and RPC.

Production deployment https://ezmerch-nsgfuww6r-9i9e.vercel.app was promoted successfully. Live browser verified /terms, admin earnings with legacy fee payer and unchanged $44.70, and the owner-equivalent order detail with gross/fee/net breakdown at desktop and 390px mobile widths. The migration and actual transfer policy were tested without initiating a real payment or changing an existing transfer.
