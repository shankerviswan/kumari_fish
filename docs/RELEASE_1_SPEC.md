# RELEASE 1 SPEC — Kumari Fish Market

**Goal:** Sell locally, learn demand & delivery economics, keep the system simple and maintainable.

## IN SCOPE

- Products + variants (bilingual, photos, stock, sizes/prices)
- Fixed combos (2–3 max) with **atomic** stock deduction from components
- One simple coupon type
- Named delivery zones (locality + PIN → zone → charge / free threshold)
- Delivery slots with capacity + cut-off
- Guest checkout only
- Razorpay (server-side verification + webhooks) + optional COD
- WhatsApp orders entered by owner in admin (same inventory system)
- Essential admin + order status via private secure token
- English default + Tamil switch

## OUT OF SCOPE (Release 2+)

Build-your-own box, customer accounts, reviews, advanced promotions, batch/FEFO inventory, courier, complex roles.

## CORE RULES (non-negotiable)

- Server is the single authority for prices, stock, eligibility and totals
- Money stored as integer paise
- Every price, discount, delivery charge and tax is snapshotted on the order
- All inventory changes go through InventoryMovement records
- Critical operations must be transactional and idempotent
- Never trust browser-sent prices, discounts or stock

## STATES

**Inventory**  
Available → Reserved → Committed → Sold  
or Released / Damaged

**Order**  
PendingPayment → Confirmed → Packed → OutForDelivery → Delivered  
or Cancelled / FailedDelivery

**Payment**  
Unpaid → Pending → Paid / Failed / Refunded  
(+ COD collection state: PendingCollection → Collected / NotCollected)

## PRICING ORDER (server only)

1. Product / combo prices  
2. Fixed combo price  
3. Simple coupon (eligible non-combo items only)  
4. Delivery charge or free  
5. Final total

## ADDITIONAL RULES

- Stock hold time is configurable (example: 15 minutes)
- Owner must confirm COD orders from new customers before packing
- Track order source: `web` or `whatsapp`
- Combo is unavailable if any component lacks stock
