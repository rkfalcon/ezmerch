# Sunday Sauce paid-order fulfillment recovery

Order `2765a27f-0b59-4e56-9a88-85821aa0a79a` was paid ($218.19) but Printful
rejected creation with HTTP 400 `Invalid External ID specified`. The app sent its
36-character UUID unchanged; Printful order external IDs allow only 32 characters.
Source: https://developers.printful.com/docs/ (Orders API, External ID).

The shared order adapter now removes UUID separators without truncating identity,
validates the supplier format before submission, and uses the same encoding and
explicit supplier account for external-ID lookups. No customer-facing ID changes.
Shipping webhooks continue matching the supplier's numeric order ID and account.

Recovery performed against the paid order's recorded Printful account, 18805803:
- Original and compact external-ID lookups both returned 404 before creation.
- Created draft 194355549 using the original saved address and purchased variants.
- Saved that supplier ID before confirmation, then compared all five variant/quantity
  pairs (six units) with the paid order and checked the draft's cost.
- Confirmed that same draft once. Printful returned `pending`; production cost
  including shipping and $6.50 digitization was $154.34.
- Updated VeryMerch to `fulfilling` and cleared the old error. Customer total remained
  $218.19; no second customer payment or duplicate supplier order was created.

Validation: failing regression reproduced the 36-character rejection before the
fix; full suite 224 tests passed, followed by four focused order-adapter tests
including an additional lookup/invalid-reference test. TypeScript and scoped
ESLint passed. Manual diff review checked uniqueness, legacy short references,
account routing, and shipment webhook matching. No schema change required.

Previous sandbox checkout tests mocked order creation and missed this supplier
contract. The regression now uses real-format UUIDs at the HTTP adapter boundary;
the recovered live order also verifies actual supplier acceptance. `pending` means
accepted and queued, not yet manufactured or shipped.
