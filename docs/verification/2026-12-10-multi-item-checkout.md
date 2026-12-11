# Multi-item checkout metadata repair

Sunday Sauce's five-line, six-unit cart failed before payment creation because
serialized cart data exceeded Stripe's 500-character metadata value limit.
Reproduced on production (701 characters) and in a failing sandbox regression.

Checkout now saves the complete validated cart and shipping address in an immutable
`checkout_snapshots` row before creating a PaymentIntent. Stripe metadata carries
only the snapshot UUID. The signed webhook loads that row, checks its store and
total against the payment, and supplies the full payload to order creation.
Existing PaymentIntents with inline metadata remain supported. Missing snapshots
return a retryable webhook error; failed snapshot writes prevent payment creation.

The additive migration enables RLS, revokes all customer access, and grants the
service role only SELECT/INSERT. Retain snapshots for delayed webhook processing;
do not delete pending-payment snapshots based only on age. Rollback to old code
would require preserving the snapshot-aware webhook for already-created payments.

Validation:
- 223 unit/database tests passed, including role permissions and immutability.
- Five sandbox Stripe integration tests passed: payment/refund, tax and supplier
  errors, five-line/six-unit cart through signed webhook, snapshot write failure,
  missing/mismatched snapshots, legacy metadata, duplicate webhook delivery.
- Sandbox order persistence and Printful are fixtures; no physical order was made.
- TypeScript, scoped ESLint and git diff whitespace checks passed.
- Production migration applied with migration history in one transaction.
- Production grants verified: anonymous/authenticated SELECT denied, service
  SELECT/INSERT allowed and UPDATE denied. Security advisor findings unchanged.
- Deployment `dpl_J2ttsbSuDybXSWpc4E7QxtghEZQx` built successfully and was promoted.
- Staged and live `https://www.verymerch.com/api/checkout` returned HTTP 200 for
  four quarter-zip variants (quantities 1,2,1,1) plus one beanie. Production snapshot
  verified five lines/six units. Only unpaid payment intents were created.
- Code committed as `e67b2da` and pushed to `codex/product-template-lineup` (PR #4).
