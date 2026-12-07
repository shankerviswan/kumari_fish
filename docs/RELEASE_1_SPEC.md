# RELEASE 1 SPEC — Kumari Fish Market

The project plan (`PROJECT_PLAN_V2.md`) governs anything not covered here.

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
- English default + Tamil switch (Tamil from the start)
- One screen set with translation tables (no copied screens per language); product text stored per language in admin; fallback to English; more languages (Malayalam) and a Tanglish option (Tamil in English letters) can be added later as data
- Owner email alert for each new order
- HSN and tax-rate fields per product
- A billing method approved by the CA from the first sale
- Show a copyable private order status link immediately after order creation. Customer email is optional. Agree the link lifetime and expired-link recovery before implementing order status.
- Order rating after delivery (1 to 5 stars, comment; only buyers; shown publicly only after owner approval) and a "Report a problem" button with photo
- Optional usual price (MRP) per size, shown crossed out with "Save ₹X" only when set; the charged price is always the selling price
- Language chooser is a dropdown (English, Tamil; Tanglish and Malayalam later)

## OUT OF SCOPE (Release 2+)

Build-your-own box, customer accounts, reviews, advanced promotions, batch tracking / FEFO inventory, automated invoicing (only if the CA accepts the interim billing method), courier, complex roles.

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
- Owner must confirm COD orders from new customers before packing (`AwaitingConfirmation`)
- Track order source: `web` or `whatsapp`
- Combo is unavailable if any component lacks stock
