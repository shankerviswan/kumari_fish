# Document updates for Grok (Kumari Fish Market, Version 2)

Apply only these changes. Do not expand Release 1 scope.

## STATE_TRANSITIONS.md (single source for states)

1. COD: add order state `AwaitingConfirmation` with its own configurable hold (for example, until the slot cut-off). Online payment hold timeout must not apply to it. Add transitions to `Confirmed` and `Cancelled`.
2. "New customer" for COD = phone number with no previous `Delivered` order.
3. Failed payment attempt: keep the order open and allow retry until the hold expires, then cancel. Confirm only captured payments.
4. Payment captured after cancellation or release: record it as paid, set a `NeedsReview` flag, then reconfirm (if stock and slot allow) or refund.
5. `FailedDelivery`: allow redelivery or cancellation; mark returned stock resaleable or damaged.
6. Expired holds: released by a scheduled job.
7. Stock: add a `Received` movement. Keep on-hand and reserved quantities, updated in the same transaction as the InventoryMovement record.
8. Slot capacity is counted in orders. Capacity and coupon limits count non-cancelled orders and are checked in the same transaction as order creation.
9. COD collection: `Collected` sets payment to `Paid`.
10. Add tests: unconfirmed COD order is not expired by the online timeout; late captured payment is flagged; slot and coupon limits hold under concurrent orders.

## RELEASE_1_SPEC.md (keep to one page)

- Add: "The project plan governs anything not covered here."
- Add to scope: owner email alert for new orders, HSN and tax rate fields per product, a CA-approved billing method from the first sale, Tamil from the start.
- Optional: customer email, "save status link" button.
- Deferred: batch tracking; automated invoicing only if the CA accepts the interim billing method.
- Merge pricing steps 1 and 2.
- Link to STATE_TRANSITIONS.md instead of repeating states.

## HANDOVER.md

- Replace "If something is not listed in Release 1 or the one-page spec" with wording that the spec is read with the project plan, which governs anything the spec does not cover.
- Move bilingual setup to step 1.

## PROJECT_PLAN_V2.md

- Replace repeated state lists with a link to STATE_TRANSITIONS.md.
- Call it the Version 2 baseline (design system and open decisions are not yet approved).
- Proof-of-concept may run alongside design; one-week checkpoint with pass criteria, including hold expiry and last-item buying.

## FIRST_DESIGN_PROMPT.md and design system

- Replace with the revised prompt (v2.1). Update the plan's palette after the owner picks a design.
