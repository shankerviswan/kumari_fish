# State Transitions — Kumari Fish Market (Release 1)

## Inventory (per Variant)

| From       | To         | Trigger                          | Notes                                      |
|------------|------------|----------------------------------|--------------------------------------------|
| Available  | Reserved   | Checkout / payment initiation    | Online: configurable hold (e.g. 15 min). COD: until staff act |
| Reserved   | Committed  | Order confirmed                  | COD confirmation or successful payment    |
| Reserved   | Released   | Online timeout / cancel / owner force-release | Stock becomes available again             |
| Committed  | Sold       | Order fulfilled / delivered      | Final state for successful order          |
| Committed  | Released   | Cancellation after confirmation  | Only if items are still resaleable        |
| Any        | Damaged    | Manual adjustment by owner/staff | Record reason                              |
| —          | Available  | Stock `Received` (new stock in)  | Movement type `Received`                   |

All changes must create an `InventoryMovement` record  
(type, quantity, reason, actor, related order/line, timestamp).

Track on-hand, reserved and committed quantities per variant. Sellable stock is on-hand minus reserved minus committed. Record each counter change and its movement in the same transaction.

- Reserve by increasing reserved. Aggregate quantities across standalone items and combo components before checking availability.
- Confirm by moving quantities from reserved to committed.
- Deliver by decreasing both committed and on-hand. Failed delivery keeps the quantities committed until redelivery or final disposition.
- Release an active hold by decreasing reserved. On cancellation after confirmation, decrease committed once the goods are accounted for. Also decrease on-hand for units that cannot be resold. Stock still out on a delivery run stays committed until disposition.
- Receiving stock increases on-hand. A manual damage adjustment against sellable stock decreases on-hand. Damage to reserved or committed units must be handled through the affected order so quantities remain consistent.

**Rule:** Two concurrent customers must never both successfully reserve the last unit. Use database transactions + appropriate locking/constraints.

---

## Order

| From            | To               | Trigger                     |
|-----------------|------------------|-----------------------------|
| —               | PendingPayment   | Customer completes checkout |
| —               | AwaitingConfirmation | Any COD order is placed |
| Cancelled       | Confirmed        | Owner resolves late payment after reacquiring stock, slot and any coupon usage |
| PendingPayment  | Confirmed        | Captured payment only       |
| PendingPayment  | Cancelled        | Online hold expires, or the Razorpay order could not be created at checkout |
| AwaitingConfirmation | Confirmed   | Owner/staff confirms COD, at any time |
| AwaitingConfirmation | Cancelled   | Owner/staff cancels; stock and slot capacity are released |
| FailedDelivery  | OutForDelivery   | Owner arranges redelivery   |
| FailedDelivery  | Cancelled        | Owner cancels; returned stock marked resaleable or damaged |
| Confirmed       | Packed           | Owner/staff marks packed    |
| Packed          | OutForDelivery   | Delivery run starts         |
| OutForDelivery  | Delivered        | Successful delivery         |
| OutForDelivery  | FailedDelivery   | Customer unavailable / refused |
| Any active      | Cancelled        | Owner cancels (with stock release rules) |

---

## Payment (independent of fulfilment)

| From     | To       | Trigger                          |
|----------|----------|----------------------------------|
| Unpaid   | Pending  | Payment initiated (Razorpay)     |
| Pending  | Paid     | Successful webhook / verification|
| Pending  | Failed   | Hold expires without a verified capture, or payment could not be started |
| Failed   | Paid     | Verified late capture; evaluate for review |
| Paid     | Refunded | Refund processed                 |

**Rules**
- Track each gateway payment attempt separately. A failed attempt leaves the order pending and its hold intact. Retry is available until expiry and reuses the same gateway order. A payment reported as failed can still be captured later under the same payment ID; its attempt then becomes paid. Only a verified capture can confirm an online order.
- Deduplicate webhook deliveries by event ID and apply capture/refund effects once per gateway transaction. Verify the gateway order, amount and currency against the frozen order. Record additional verified captures separately for refund review. They must never confirm the order again or move stock again.
- A failure event arriving after capture cannot downgrade a paid order. Mark a payment refunded only after the refund is confirmed.
- Payment captured after cancellation or release: record it as Paid, set a `NeedsReview` flag, then allow the owner to reconfirm only if stock, an eligible slot and any required coupon usage can be reacquired atomically at the frozen price. If the original terms cannot be honored, resolve through a refund.
- `AwaitingConfirmation` does not expire. The order keeps its stock and slot until staff confirm or cancel it, even after the slot cut-off, and any deadline saved on an older COD order is ignored. A new order still cannot be placed after the slot cut-off. An online hold never runs past its slot cut-off.
- Staff confirm every COD order. An earlier `Delivered` order on the same phone number does not skip `AwaitingConfirmation`.
- Expired online holds are released by a scheduled job. Capture processing also checks the hold deadline under the same transaction lock, so a delayed expiry job cannot confirm an expired hold. Force-release cancels the order and releases its hold atomically.
- Slot capacity is counted in orders. Slot capacity and coupon limits count non-cancelled orders and are checked in the same transaction as order creation.

**COD extra states**  
PendingCollection → Collected / NotCollected  
`Collected` sets payment to `Paid`.

---

## Critical Edge Cases (must be tested)

1. Reservation expires before payment webhook arrives → payment goes to manual review
2. Delayed or repeated webhooks → never create duplicate orders or incorrect stock changes
3. Duplicate payment attempts / double-submit
4. COD confirmed then later cancelled or customer unavailable
5. Owner force-releases a reservation
6. Product price or stock changes after an order snapshot is taken → snapshot wins
7. Late captured payment (after cancel/release) is flagged `NeedsReview`, never lost
8. Unconfirmed COD order never expires and can still be confirmed after the slot cut-off
9. Slot and coupon limits hold under concurrent orders
