# Sunday Sauce fulfillment repair — December 10, 2026

The manually created quarter zip was published without a Printful sync product or variant IDs. Manual creation now connects the selected artwork placement to Printful and saves confirmed variant IDs and stock before returning a draft. Publication and public product selectors exclude variants without fulfillment IDs or valid prices. The owner dashboard distinguishes incomplete setup from pending stock. Manual products participate in background stock checks without requiring a global lineup template.

## Live catalog repair

- Sunday Sauce store: `d261d4c2-6e4c-45d7-8941-9be8cd88b4e9`.
- Quarter zip: `21ee78cc-c50d-477f-abe1-daf88272c6d7`, Printful sync product `506922839`.
- Preserved uploaded artwork, title, description, selected variants, and $37 price. Connected all 20 variants to left-chest DTF printing. Confirmed all 20 are available for US delivery and artwork is accepted. Stored four permanent supplier mockups, mapped to every size of their color.
- Audited all nine published/active products and 597 enabled variants against current Printful stock, sync IDs, and accepted artwork. Existing disabled products remain disabled.
- Checked all 22 catalog price groups with a real fulfillment estimate, without creating an order. The user approved raising only underpriced variants to preserve typical dollar margin. Three 5XL Bella + Canvas T-shirt colors increased from $20 to $28; eighteen 5XL Gildan hoodie colors increased from $31 to $39. All other prices stayed unchanged. Added a verified price floor to those variants so reducing them below production cost cannot make them appear purchasable.

## Checkout fixes

Printful returns some numeric prices with floating-point noise (for example `5.090000000000001`). The cents parser now tolerates numerical noise while rejecting real fractional cents and invalid/unsafe amounts. Manual clothing receives its tax category from the supplier catalog title when there is no global template. Selected manual fulfillment technique is used for stock checks.

## Verification

- 222 tests pass; TypeScript passes; scoped lint passes. Full lint retains the existing cart-provider effect error and pre-existing warnings.
- Database migration `20261210164802_manual_product_fulfillment` applied and recorded transactionally. Real PGlite trigger tests prove authenticated clients cannot spoof manual stock and template snapshots remain authoritative.
- Database security advisors: seven existing findings before and after; zero new findings.
- All nine products passed live stock, artwork, and fulfillment-connection audit. All audited price groups have positive merchandise margin after the approved corrections.
- Desktop and mobile browser smoke test (no horizontal overflow): quarter zip displays its branded garment photo and color/size selectors, adds to cart at $37, and reaches checkout.
- Deployed checkout tests for the quarter zip, corrected 5XL tee, and corrected 5XL hoodie successfully created unpaid Stripe payment intents. Sample US-address totals: $46.19, $33.35, and $48.19 respectively. Totals are address-dependent.
- Final production deployment: `dpl_HDqtp1JKgz2FgcCVcb141K8LSSBg`, `https://ezmerch-exq6u16yg-9i9e.vercel.app`, promoted to VeryMerch.
- Review ran sequentially in the main context per the user's AGENTS instructions; no independent reviewer participated. Correctness, security, data migration, reliability, testing, and adversarial checks covered the change. Authenticated owner form interaction was not exercised.

No payment was confirmed, no fulfillment order was created, and no bank transfer was tested. One real paid order remains necessary to prove confirmation email, fulfillment submission, tracking, owner earnings transfer, and final delivery.

## Recovery

Original catalog data is in `/tmp/sunday-products-before.json`; per-product repair backups are in `/tmp/manual-product-<id>-before.json` and `/tmp/store-price-<id>-before.json` on the operator machine. Compare current timestamps before restoring so subsequent owner edits are preserved. Hide the quarter zip before removing its fulfillment mapping. The created Printful product can remain unused; no paid order was created. Revert the app deployment with Vercel if needed. The stock-trigger migration can remain in place with older code; to revert it, restore `private.apply_product_stock` from migration `20260917183224_sync_printful_availability.sql`.
