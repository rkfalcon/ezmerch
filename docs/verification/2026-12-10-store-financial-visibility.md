# Store sales and earnings visibility

Admin store Overview and owner Overview share the same all-time financial summary. The shared Orders component shows order total, net merchandise sales, owner profit share, net transfers to Stripe and earnings status per order, with 25 orders per page. Admin product lineup moved into Products so Overview is immediately visible.

Financial rules: merchandise sales exclude shipping, tax and unpaid/failed/canceled/refunded orders. Owner earnings prefer the earnings ledger's current share, preserving expiry and adjustments; older orders fall back to the recorded subtotal less platform fee and explicitly report unavailable transfer history. Transfers are transferred minus reversed cents, never labeled bank payouts. Eligible balances are separate from setup-pending/disputed balances. No buyer views or payment actions changed.

All order batches are fetched with a store filter and deterministic ordering rather than assuming one API response contains every order. Pages authorize the store before the service-only loader is called. Only explicit customer and owner financial fields are selected; supplier details are excluded.

Verification: 241 tests passed, including refunds/unpaid sales, ledger adjustments, reversals, legacy ambiguity and 1,101-order aggregation across API batches. TypeScript, scoped ESLint and diff checks passed. Sunday Sauce read-only query confirmed $197 merchandise sales, $44.70 current owner share and $44.70 net transferred to Stripe.
