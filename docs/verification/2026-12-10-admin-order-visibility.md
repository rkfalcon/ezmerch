# Admin Printful order visibility

All Orders and each store's Orders tab now link to an admin-only order detail page.
The page reads the saved supplier order ID with the payment's original Printful
account; it never changes order state or submits a supplier order. Reads bypass
fetch caching and time out after 15 seconds. Printful outages preserve the local
order details and show a retry message instead of implying a current supplier state.

The view includes customer totals, exact supplier variants and quantities, item
stock flags, supplier errors/approval flags, current Printful order status, separate
shipment statuses, tracking, picked/printed counts, supplier cost breakdown,
shipping address and the actual dashboard URL returned by Printful. A refresh
button fetches live data again. Unknown supplier statuses remain visible. External
links allow only HTTP(S), and buyer PII is behind requireAdmin and order RLS.

Refund is now labeled Issue refund under Available actions. Fulfillment badges in
admin lists use a neutral style. The detail page explains that refund is an action
and does not cancel supplier production. No refunds or supplier writes were made.

Sunday Sauce live read: Printful order 194355549 was pending, with five lines/six
units, no order error and all item stock flags false. Shipment 89359234 separately
reported outstock with no shipped date or tracking number. This raw shipment status
is exposed without treating it as proof that any specific item is unavailable.

Validation: 231 tests passed; scoped lint and TypeScript passed. Adapter tests verify
historical-account routing, no-store reads and timeout; display tests check status
labels, safe external URLs, missing costs versus zero and currency rounding.

Production deployment `dpl_GqK4zrE9SF2PQqvMHwTnehJ2Qend` promoted. Verified in the
signed-in Chrome admin session: All Orders shows View order and Issue refund;
View order loads all five item rows, supplier pending status, cost breakdown,
shipment details and the correct Printful link. Refresh changed the live-check
timestamp while preserving the order. No payment actions were clicked.
