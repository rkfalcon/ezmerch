# Actual order net profit — December 10, 2026

Deployed and verified on VeryMerch production. Admin Overview, All Orders and order details now use private provider financial snapshots. Replaced Platform Retained with actual costs, Stripe fees, owner earnings and net profit. Removed the visible Issue refund controls from admin order list and detail pages.

Sunday Sauce's existing order was reconciled against live provider records: payment $218.19, Printful total $154.34, Stripe fee $6.63, owner earnings/transfers $44.70, current VeryMerch net $12.52. Browser verification confirmed these values on all three admin surfaces. No payment, refund or supplier order was changed.

Net uses Stripe balance transaction net less customer tax liability, Printful's reported total and the greater of owner earnings or unreversed owner transfers. Printful totals include shipping and additional charges and can change during fulfillment. This is order net before general business overhead. Missing provider data, unresolved disputes and unsupported reconciliation cases remain pending, never zero-cost profit.

A five-minute scheduled job processes oldest snapshots in batches. Provider snapshots are service-only with RLS; owner and buyer views do not receive these records. Migration initializes existing and future order snapshots.

Validation: 249 full tests passed; eight focused tests passed again after final guards. TypeScript, scoped ESLint, production build and git diff checks passed. Database security advisor findings were unchanged. Production reconciliation returned HTTP 200 and checked the existing order. Live browser verified clickable overview cards, financial order columns, order cost breakdown, and absence of refund controls.
