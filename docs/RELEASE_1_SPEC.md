# RELEASE 1 SPEC — Kumari Fish Market

The project plan (`PROJECT_PLAN_V2.md`) governs anything not covered here.

**Goal:** Sell locally, learn demand & delivery economics, keep the system simple and maintainable.

## IN SCOPE

- Products + variants (English copy at launch, photos, stock, sizes/prices)
- Fixed combos (2–3 max) with **atomic** stock deduction from components
- One simple coupon type
- Named delivery zones (locality + PIN → zone → charge / free threshold)
- Delivery slots with capacity + cut-off
- Guest checkout only
- Razorpay prepaid checkout with server-side verification and capture webhooks. COD is deferred.
- Website checkout for all launch orders. Keep a WhatsApp contact button for questions and order help.
- Essential admin + order status via private secure token
- English-only public storefront at launch, including checkout and order status. Launch navigation exposes English only.
- Retain shared screens, translation tables, existing Tamil content, and English fallback. Tamil copy review and public language switching are post-launch work.
- HSN and tax-rate fields per product
- A billing method approved by the CA from the first sale
- Show a copyable private order status link immediately after order creation. Collect a mobile number and full street address for delivery. Do not require email. Agree the link lifetime and expired-link recovery before implementing order status.
- Order rating after delivery (1 to 5 stars, comment; only buyers; shown publicly only after owner approval) and a "Report a problem" button with photo
- Optional usual price (MRP) per size, shown crossed out with "Save ₹X" only when set; the charged price is always the selling price

## OUT OF SCOPE (Release 2+)

COD, automated email and WhatsApp notifications, build-your-own box, customer accounts, reviews, advanced promotions, batch tracking / FEFO inventory, automated invoicing (only if the CA accepts the interim billing method), courier, complex roles.

## CORE RULES (non-negotiable)

- Server is the single authority for prices, stock, eligibility and totals
- Money stored as integer paise
- Snapshot prices, discounts, delivery charges and taxes at order creation before initiating payment. Retries keep the frozen total.
- All inventory changes go through InventoryMovement records
- Critical operations must be transactional and idempotent
- Never trust browser-sent prices, discounts or stock

## STATES

See `STATE_TRANSITIONS.md` (single source for all states).

## PRICING ORDER (server only)

1. Product prices, or the fixed combo price  
2. Simple coupon (eligible non-combo items only)  
3. Waive delivery when the discounted item total meets or exceeds the zone threshold. Otherwise apply the zone charge.
4. Final total

## ADDITIONAL RULES

- Stock hold time is configurable (example: 15 minutes)
- Use the admin **To pack** queue for orders with a verified matching capture. Handle refunds in the Razorpay dashboard at launch and reconcile the refund status in the app.
- Keep public ordering disabled until a real Test Mode checkout and capture webhook pass. Retain the existing COD services and tests.
- Make order submission and payment retries idempotent so a retry does not create a second order or reserve stock again.
- Record launch orders with source `web`. Manual WhatsApp order entry is outside Release 1.
- Combo is unavailable if any component lacks stock
