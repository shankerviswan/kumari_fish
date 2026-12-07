# Architecture Notes — Kumari Fish Market (Release 1)

**Primary stack**
- Frontend & API routes: Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui
- CMS & Admin: Payload CMS
- Database: PostgreSQL
- Payments: Razorpay (custom adapter)
- Hosting: Paid Node.js host (commercial use)

Shopify remains a documented fallback if the technical PoC proves too heavy.

## Core Principles

1. **Server is the single authority**  
   Prices, stock availability, delivery eligibility, discounts and totals are always calculated on the server. Never trust values sent by the browser.

2. **Money as integer paise**  
   Store and calculate all monetary values as whole paise (integers). Convert only for display.

3. **Inventory via movements**  
   Do not rely on a single mutable stock number alone. Record every change as an `InventoryMovement` (type, quantity, reason, actor, related order, timestamp). This supports reservations, releases, audits and future batch tracking without rewriting core logic.

4. **Order line snapshots**  
   At order creation, before initiating gateway payment, snapshot product/combo name, unit price, quantity, discounts, delivery charge and tax on the order. Historical orders must remain correct even if product prices change later.

5. **Idempotent critical paths**  
   Order creation, payment webhooks and stock updates must be safe to retry. Use unique constraints and idempotency keys where appropriate.

6. **Configuration over hardcoding**  
   Zones, charges, free thresholds, slot capacity, COD limit, hold time, coupons and content live in admin. Code only enforces the *how*.

7. **Keep it simple**  
   No generic rule engines or promotion DSLs in Release 1. Prefer clear, readable code. Future features (build-your-own box, accounts, etc.) should be additive.

## Suggested High-Level Structure

```
/apps or /src
  /app                    # Next.js App Router (storefront + API routes)
  /collections            # Payload collections (Product, Variant, Combo, Order, etc.)
  /lib
    /pricing              # Server-side price calculation
    /inventory            # Reservation, commit, release helpers
    /payments             # Razorpay adapter + webhook handling
    /delivery             # Zone + locality/PIN lookup
  /components             # UI components
```

## Key Data Relationships (Release 1)

- Product → has many Variants (size, price, stock)
- Combo → references multiple Variants + quantities
- Order → has many OrderLines (snapshot of product/combo at time of order)
- Order → has one aggregate Payment record and can have multiple PaymentAttempt records, each keyed by its gateway payment ID when available. Record captures and refunds against their attempts.
- InventoryMovement → linked to Variant and optionally to Order/OrderLine

## Technical PoC Checklist (must pass before production code)

1. Create product with 250g / 500g variants and stock
2. Create fixed combo that deducts component stock atomically
3. Accept Razorpay payment with server-side signature + webhook verification (including delayed / duplicate cases)
4. Calculate delivery charge from owner-managed named zone + locality/PIN list

## Security & Operational Notes

- Keep secrets (Razorpay keys, DB credentials) out of Git
- Restrict admin by role (Owner full, Staff limited)
- Rate-limit checkout and coupon attempts
- Use database transactions for any operation that touches stock + order + payment together
- Plan for regular database backups from day one
