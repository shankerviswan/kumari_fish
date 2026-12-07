# Technical Proof of Concept: Kumari Fish Market

Purpose: prove the risky parts work before building the real app. The PoC is disposable. It may run alongside design. Review at one week against the pass criteria below.

## Scope (nothing else)
Server, database and a bare test page or script. No styling. Use Razorpay test mode only.

## Checks and pass criteria

| # | Check | Pass when |
|---|-------|-----------|
| 1 | Product with 250g and 500g variants and stock | Stock is stored per variant. Every change creates an InventoryMovement (type, quantity, reason, actor, order, time). On-hand and reserved update in the same transaction. |
| 2 | Fixed combo | Buying a combo reduces each component's stock together, or not at all. Combo shows unavailable if any part is out. |
| 3 | Last item race | Two customers pay for the last unit at the same moment. Exactly one order gets it. The other is told clearly. Run 100 times with no oversell. |
| 4 | Hold and expiry | Stock is held for the configured minutes. A scheduled job releases expired holds. COD orders in AwaitingConfirmation are not released by the online timer. |
| 5 | Razorpay payment | Server creates the order and checks the signature. Confirmation uses the webhook, not the browser. Prices come from the server only. |
| 6 | Webhook problems | Delayed, repeated and out-of-order webhooks never create a second order or change stock twice (idempotent by event id). |
| 7 | Late payment | A payment captured after the hold expired is recorded as Paid, flagged NeedsReview, and the owner can reconfirm or refund. |
| 8 | Failed payment retry | A failed attempt keeps the order open until the hold ends. Only captured payment confirms. |
| 9 | Delivery charge | A PIN and locality map to an owner-edited zone and give the right charge or free delivery. Unknown PIN is refused. Zones are data, not code. |
| 10 | Slot and coupon limits | Under 50 concurrent orders, slot capacity and coupon use limits are never exceeded (cancelled orders do not count). |
| 11 | Price snapshot | Changing a price or stock after an order does not change that order. |
| 12 | Order link | The private order link works with no login, cannot be guessed, and expires. |
| 13 | Languages | A screen text and a product name switch between English and Tamil from data. A missing translation falls back to English. |

## Deliverables
- Short results table (pass or fail for each check, with notes)
- Test scripts for checks 3, 4, 6, 7 and 10 (these are the ones most likely to break)
- List of surprises, costs and decisions for the real build

## Owner inputs needed
Razorpay test keys, hosting choice, a sample zone and PIN list, the COD confirmation hold, and the CA's billing method.

## After the PoC
If all checks pass, start the real build in the order given in `handover/HANDOVER.md`. If any fail, fix the design or rules first.
