# Order Delivery Address Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Collect and store full delivery details (`delivery_pin`, `delivery_locality`, `street_address`, and optional `landmark`) on every order, validate street address at checkout, and display the address on `/[locale]/orders/[token]`.

**Architecture:** Add SQL migration `web/db/migrations/003_order_delivery_address.sql` adding four nullable columns to `orders` (nullable so existing dev/test orders remain valid without backfill). Update `checkout()` in `web/src/server/checkout.ts` and `POST /api/checkout` to require a non-empty `streetAddress` (optional `landmark`) and save `delivery_pin`, `delivery_locality`, `street_address`, and `landmark` in the order creation transaction. Update `CheckoutView` to collect street address + landmark, and update `readOrderByToken` + `OrderStatusView` to show the full delivery address.

**Tech Stack:** PostgreSQL 16 (`web/db/migrations/`), Next.js App Router, TypeScript, Vitest (`web/tests/business/milestone.test.ts`), Harbour Morning Tailwind tokens.

## Global Constraints

- Keep existing local named-zone delivery rules (`locality` + `pin` must match `localities`). Do not expand PIN coverage to India-wide.
- Server remains the authority for validation, pricing, stock, and totals.
- Existing `orders` rows must remain readable (new columns nullable in SQL; `checkout()` enforces non-empty `streetAddress` for new orders).
- English launch only; keep Harbour Morning styling on checkout and order status.
- Run `npm run migrate:app` on `kumari` and run `npm test` against `kumari_test` (`DATABASE_URL='postgresql://poc@/kumari_test?host=/opt/projects/kumari_fish/poc/.pgsock&port=5433' npm test`).
- Do not commit unless the user asks.

## File Map

| File | Role |
| --- | --- |
| `web/db/migrations/003_order_delivery_address.sql` | Add `delivery_pin`, `delivery_locality`, `street_address`, `landmark` to `orders` |
| `web/src/server/checkout.ts` | Accept `streetAddress` + optional `landmark`, validate non-empty `streetAddress`, insert all 4 columns |
| `web/src/app/api/checkout/route.ts` | Pass `streetAddress` and `landmark` from request body to `checkout()` |
| `web/src/server/orderLink.ts` | Return `deliveryPin`, `deliveryLocality`, `streetAddress`, `landmark` from `readOrderByToken()` |
| `web/tests/business/milestone.test.ts` | Add test covering saved delivery address + rejection of blank street address |
| `web/src/components/store/checkout-view.tsx` | Add Street address (required) and Landmark (optional) inputs; send them in `POST /api/checkout` |
| `web/src/components/store/order-status-view.tsx` | Show delivery address + locality + PIN in Delivering To card; fix `PendingPayment` comment & post-dispatch WhatsApp line |
| `design/harbour-morning-notes.md` | Mark delivery address & order-status copy items resolved |

---

### Task 1: Migration, checkout server, API, orderLink, and business tests

**Files:**
- Create: `web/db/migrations/003_order_delivery_address.sql`
- Modify: `web/src/server/checkout.ts`
- Modify: `web/src/app/api/checkout/route.ts`
- Modify: `web/src/server/orderLink.ts`
- Modify: `web/tests/business/milestone.test.ts`

**Interfaces:**
- `CheckoutInput` adds:
  - `streetAddress: string` (required, trimmed; throw `DomainError("ADDRESS", "Enter your street address for delivery.")` if empty)
  - `landmark?: string` (optional, trimmed; stored as `null` when empty)
- `readOrderByToken()` return adds:
  - `deliveryPin: string | null`
  - `deliveryLocality: string | null`
  - `streetAddress: string | null`
  - `landmark: string | null`

- [ ] **Step 1: Create migration `web/db/migrations/003_order_delivery_address.sql`**

```sql
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS delivery_pin text,
  ADD COLUMN IF NOT EXISTS delivery_locality text,
  ADD COLUMN IF NOT EXISTS street_address text,
  ADD COLUMN IF NOT EXISTS landmark text;
```

- [ ] **Step 2: Update `web/src/server/checkout.ts`**

Add `streetAddress: string` and `landmark?: string` to `CheckoutInput`.
Validate `const streetAddress = input.streetAddress.trim()` early (before stock/slot reservation): if `!streetAddress`, throw `new DomainError("ADDRESS", "Enter your street address for delivery.")`.
Trim `landmark` to `input.landmark?.trim() || null`.
Include `delivery_pin`, `delivery_locality`, `street_address`, `landmark` in `INSERT INTO orders (...)` using `input.pin.trim()`, `input.locality.trim()`, `streetAddress`, `landmark`.

- [ ] **Step 3: Update `web/src/app/api/checkout/route.ts`**

Add `streetAddress?: string` and `landmark?: string` to `Body`, and pass `streetAddress: body.streetAddress ?? ""` and `landmark: body.landmark` to `checkout()`.

- [ ] **Step 4: Update `web/src/server/orderLink.ts`**

Select `o.delivery_pin, o.delivery_locality, o.street_address, o.landmark` in `readOrderByToken()` and return `deliveryPin`, `deliveryLocality`, `streetAddress`, `landmark`.

- [ ] **Step 5: Update existing tests & add address test in `web/tests/business/milestone.test.ts`**

Update any existing `checkout({ ... })` calls in `milestone.test.ts` to include `streetAddress` (e.g. `"24 Beach Road, Kottar"`).
Add a test verifying:
1. Blank `streetAddress` rejects with `DomainError` (`"ADDRESS"`).
2. A valid order saves `deliveryPin`, `deliveryLocality`, `streetAddress`, and `landmark`, and `readOrderByToken(token)` returns all four.

- [ ] **Step 6: Run migrations and tests**

Run:
```bash
cd /opt/projects/kumari_fish/web
npm run migrate:app
DATABASE_URL='postgresql://poc@/kumari_test?host=/opt/projects/kumari_fish/poc/.pgsock&port=5433' npm test
npm run typecheck
```
Expected: migration applies cleanly, all tests pass, typecheck clean (or note only pre-existing errors if any).

---

### Task 2: Checkout form inputs & Order Status display

**Files:**
- Modify: `web/src/components/store/checkout-view.tsx`
- Modify: `web/src/components/store/order-status-view.tsx`
- Modify: `design/harbour-morning-notes.md`

**Interfaces:**
- Consumes: `POST /api/checkout` (`streetAddress`, `landmark`) and `readOrderByToken` (`deliveryPin`, `deliveryLocality`, `streetAddress`, `landmark`)
- Produces: Checkout form with required Street address + optional Landmark; Order Status Delivering To card showing full address; updated notes.

- [ ] **Step 1: Add Street address & Landmark to `web/src/components/store/checkout-view.tsx`**

In the Delivery section (alongside PIN + locality):
- Required `Street address` input (`id="checkout-street"`, placeholder `"House / flat no., street name"`).
- Optional `Landmark` input (`id="checkout-landmark"`, placeholder `"Near temple, school, or junction (optional)"`).
- Send `streetAddress` and `landmark` in `POST /api/checkout`.
- Disable submit if `!streetAddress.trim()` (in addition to existing `pending`, `slots.length === 0`, `!locality`).

- [ ] **Step 2: Display address in `web/src/components/store/order-status-view.tsx`**

In the **Delivering To** card:
- Show `customerName` and `phone` (as today).
- Show `streetAddress` (and `landmark` if present).
- Show `deliveryLocality` and `deliveryPin` (e.g. `Nagercoil · 629001`) when present.
- Also apply the two small review cleanups while in this file:
  - Update the `timelineForStatus` comment so it accurately describes `PendingPayment`.
  - Shorten the hero WhatsApp sentence for `OutForDelivery`, `Delivered`, and `FailedDelivery` (e.g. `"Need help with your order? Message us on WhatsApp."`).

- [ ] **Step 3: Update `design/harbour-morning-notes.md`**

Remove the resolved items from **Open follow-ups** (delivery address on orders, timeline comment, post-dispatch WhatsApp line) and update the checkout / order-status notes to reflect that street address, landmark, locality, and PIN are now collected and shown.

- [ ] **Step 4: Visual & end-to-end smoke**

At ~390px and ~1280px:
1. Open `/en/checkout` with an item in cart → enter name, phone, PIN, locality, street address, landmark → Place order.
2. Confirm redirect to `/en/orders/[token]` displays the street address, landmark, locality, and PIN in the Delivering To card.
3. Confirm `npm run typecheck` passes on touched files. No commit.

---

### Task 3: Review gate (human)

- [ ] Review checkout + order status at ~390px and ~1280px, then accept (and decide whether to commit).

---

## Execution Handoff

Plan saved to `docs/superpowers/plans/2026-12-18-order-delivery-address.md`.

**Two execution options:**
1. **Subagent-Driven (recommended)** — fresh subagent per task, review between tasks
2. **Inline Execution** — run tasks in this session with checkpoints

Which approach?
