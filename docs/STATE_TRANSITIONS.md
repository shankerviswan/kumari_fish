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

All changes must create an `InventoryMovement` record  
(type, quantity, reason, actor, related order/line, timestamp).

**Rule:** Two concurrent customers must never both successfully reserve the last unit. Use database transactions + appropriate locking/constraints.

---

## Order

| From            | To               | Trigger                     |
|-----------------|------------------|-----------------------------|
| —               | PendingPayment   | Customer completes checkout |
| PendingPayment  | Confirmed        | Payment success or COD confirm |
| PendingPayment  | Cancelled        | Payment fails / times out   |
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

**COD extra states**  
PendingCollection → Collected / NotCollected

---

## Critical Edge Cases (must be tested)

1. Reservation expires before payment webhook arrives → payment goes to manual review
2. Delayed or repeated webhooks → never create duplicate orders or incorrect stock changes
3. Duplicate payment attempts / double-submit
4. COD confirmed then later cancelled or customer unavailable
5. Owner force-releases a reservation
6. Product price or stock changes after an order snapshot is taken → snapshot wins
