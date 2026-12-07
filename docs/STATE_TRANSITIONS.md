# State Transitions — Kumari Fish Market (Release 1)

## Inventory (per Variant)

| From       | To         | Trigger                          | Notes                                      |
|------------|------------|----------------------------------|--------------------------------------------|
| Available  | Reserved   | Checkout / payment initiation    | Hold for configurable time (e.g. 15 min)  |
| Reserved   | Committed  | Order confirmed                  | COD confirmation or successful payment    |
| Reserved   | Released   | Timeout / payment failure / cancel | Stock becomes available again             |
| Committed  | Sold       | Order fulfilled / delivered      | Final state for successful order          |
| Committed  | Released   | Cancellation after confirmation  | Only if items are still resaleable        |
| Any        | Damaged    | Manual adjustment by owner/staff | Record reason                              |
| —          | Available  | Stock `Received` (new stock in)  | Movement type `Received`                   |
| Reserved   | Released   | Expiry                           | Released by a scheduled job                |

All changes must create an `InventoryMovement` record  
(type, quantity, reason, actor, related order/line, timestamp).

Keep on-hand and reserved quantities; update them in the same transaction as the InventoryMovement record.

**Rule:** Two concurrent customers must never both successfully reserve the last unit. Use database transactions + appropriate locking/constraints.

---

## Order

| From            | To               | Trigger                     |
|-----------------|------------------|-----------------------------|
| —               | PendingPayment   | Customer completes checkout |
| —               | AwaitingConfirmation | COD order placed (see COD) |
| PendingPayment  | Confirmed        | Captured payment only       |
| PendingPayment  | Cancelled        | Online hold expires         |
| AwaitingConfirmation | Confirmed   | Owner confirms COD          |
| AwaitingConfirmation | Cancelled   | Owner cancels / confirmation cut-off passes |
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
| Pending  | Failed   | Failure / timeout                |
| Paid     | Refunded | Refund processed                 |

**Rules**
- A failed payment attempt keeps the order open; the customer may retry until the hold expires, then it is cancelled. Only captured payments confirm an order.
- Payment captured after cancellation or release: record it as Paid, set a `NeedsReview` flag, then reconfirm (if stock and slot allow) or refund.
- `AwaitingConfirmation` has its own configurable hold (for example, until the slot cut-off). The online payment hold timeout does not apply to it.
- "New customer" for COD = a phone number with no earlier `Delivered` order. Only new customers go to `AwaitingConfirmation`.
- Expired holds are released by a scheduled job.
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
8. Unconfirmed COD order is not expired by the online payment timeout
9. Slot and coupon limits hold under concurrent orders
