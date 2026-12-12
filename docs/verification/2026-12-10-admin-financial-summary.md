# Admin financial summary and drilldowns

Admin Overview now reports exact store counts, all-order counts, merchandise sales, recorded production costs, VeryMerch merchandise profit share, owner earnings, net transfers, eligible balances, and pending/held balances across every store. Every card is a link: store/order counts open their paginated lists; financial amounts open a paginated report of contributing orders with links to store and order details. Admin Overview is in the sidebar.

Costs come from owner_earnings.production_cost_cents (sale-time cost). VeryMerch profit share is non-refunded merchandise sales minus that cost and the current owner share. It is not actual business net profit: payment fees, overhead, shipping differences, later production charges and refund-related production losses are not fully recorded here. Unknown historical costs remain unknown and are flagged on Overview; they are never treated as free production. Negative margins remain visible. Transfers are net of reversals and are not labeled bank payouts.

Access: the all-store loader enforces requireAdmin before service queries and selects explicit columns. No owner/buyer routes or grants changed. Aggregation scans bounded batches past API row limits; details and list pages paginate.

Validation: 245 tests passed, including production/profit separation, historical missing costs, refunds, reversals, expired shares, negative margins, and metric allowlisting. TypeScript, scoped ESLint and diff checks passed. Read-only ledger reconciliation: sales $197.00 = costs $133.15 + owner earnings $44.70 + VeryMerch share $19.15; net owner transfers $44.70.
