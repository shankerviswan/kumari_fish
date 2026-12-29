# Launch Safety Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make a ₹0 free-delivery setting look free on the storefront, and tell a customer clearly when payment arrived after the order was cancelled.

**Architecture:** Keep checkout, stock, payment, and order states unchanged. Put the cart and checkout delivery amount in one shared helper that matches the server rule `subtotal >= freeAbovePaise`. Change only the customer-facing copy and display for a ₹0 threshold and for a cancelled order that is already Paid. Extract small helpers so the new rules can be tested without a browser.

**Tech Stack:** Next.js App Router, existing cart/checkout/order-status views, Node test runner, PostgreSQL `kumari_test`.

## Global Constraints

- Keep this step small. Do not add request rate limits, quantity caps, line caps, name or address length checks, Telegram, WhatsApp changes, coupons, a quote API, or unmatched-webhook alerts.
- Do not change stock, pricing authority, payment confirmation, or order states. Checkout and the server remain the authority for payable totals.
- Do not change the database. No migrations.
- Catalogue, pricing, inventory, delivery, payment, and order behaviour stay unchanged except the two display fixes in this plan.
- Shop name, address, phone, hours, FSSAI, delivery charge, and the free-delivery amount come from settings or zone data.
- Launch pages stay in English.
- A ₹0 free-delivery threshold means delivery is free once the cart has items. The server already does this in `quoteCart`. The storefront must match.
- A late capture still cancels the order, marks it Paid, and sets `needs_review`. The customer page must not confirm the order or invite another payment.
- Customer contact by WhatsApp or Telegram stays as it is. Existing WhatsApp buttons may remain. Do not add a new chat channel.
- Do not commit unless the user asks.
- Do not push unless the user asks.
- Work on branch `feature/launch-safety`, not directly on `main`.
- Test command, from `web/`: `DATABASE_URL='postgresql://poc@/kumari_test?host=/opt/projects/kumari_fish/poc/.pgsock&port=5433' node --import tsx --test --test-concurrency=1 --test-force-exit tests/business/*.test.ts`
- Typecheck, from `web/`: `npm run typecheck`

## File map

| File | Role |
| --- | --- |
| `web/src/lib/deliveryAmount.ts` | Shared display helper for delivery amount and whether delivery is free |
| `web/src/components/store/cart-view.tsx` | Use the helper; show Free on the bill when the threshold is ₹0 |
| `web/src/components/store/checkout-view.tsx` | Same helper and bill rule; courier/local fee labels treat ₹0 as free |
| `web/src/components/store/home-view.tsx` | Courier line says Free when the free-above amount is ₹0 |
| `web/src/lib/orderStatusCopy.ts` | Customer copy for a cancelled order that is already paid online |
| `web/src/components/store/order-status-view.tsx` | Use that copy on the hero and the cancelled timeline |
| `web/tests/business/launch-safety.test.ts` | Tests for the ₹0 display helper, a ₹0 server quote, and the late-payment copy |

## Out of this step

- Request rate limits on checkout or PIN check
- Caps of 50 packs on one line or 30 lines
- Blank or long customer-name checks, and street-address length caps
- Telegram or a new WhatsApp contact flow
- Coupon field on checkout
- Policies-page rewrite
- Database changes

---

### Task 1: ₹0 free-delivery display

**Files:**
- Create: `web/src/lib/deliveryAmount.ts`
- Create: `web/tests/business/launch-safety.test.ts`
- Modify: `web/src/components/store/cart-view.tsx`
- Modify: `web/src/components/store/checkout-view.tsx`
- Modify: `web/src/components/store/home-view.tsx`

**Interfaces:**
- Consumes: existing `quoteCart` in `web/src/server/pricing.ts`, where `deliveryPaise = discountedItems >= input.zone.freeAbovePaise ? 0 : input.zone.chargePaise`
- Produces:
  - `deliveryAmountPaise(subtotal: number, freeAbovePaise: number, deliveryChargePaise: number | null): number | null`
  - `deliveryIsFree(subtotal: number, freeAbovePaise: number): boolean`
  - `courierFeeIsFree(chargePaise: number, freeAbovePaise: number): boolean`

The current cart and checkout helpers waive delivery only when `freeAbovePaise > 0`. A ₹0 setting still shows a charge, while the server already makes that order free.

Current cart helper:

```359:362:web/src/components/store/cart-view.tsx
function deliveryAmountPaise(subtotal: number, freeAbovePaise: number, deliveryChargePaise: number | null) {
  if (deliveryChargePaise == null) return null
  if (freeAbovePaise > 0 && subtotal > 0 && subtotal >= freeAbovePaise) return 0
```

The same `freeAbovePaise > 0` check is in `web/src/components/store/checkout-view.tsx`.

Home currently shows the courier charge when the charge is above ₹0 and hides the free-above note when that amount is ₹0:

```239:243:web/src/components/store/home-view.tsx
            {text["home.courierDelivery"]}: {copy.courierChargePaise > 0 ? formatRupees(copy.courierChargePaise) : "Free"}
            {copy.courierChargePaise > 0 && copy.courierFreeAbovePaise > 0
              ? ` · ${text["home.freeAbove"]} ${formatRupees(copy.courierFreeAbovePaise)}`
              : null}
```

Checkout fee labels have the same gap: if the charge is above ₹0 and free-above is ₹0, they show the charge only.

- [ ] **Step 1: Write the failing tests**

Create `web/tests/business/launch-safety.test.ts`:

```typescript
import "./testEnv";
import assert from "node:assert/strict";
import { test } from "node:test";
import { courierFeeIsFree, deliveryAmountPaise, deliveryIsFree } from "../../src/lib/deliveryAmount";
import { quoteCart } from "../../src/server/pricing";

test("a ₹0 free-delivery threshold makes delivery free once the cart has items", () => {
  assert.equal(deliveryIsFree(32000, 0), true);
  assert.equal(deliveryAmountPaise(32000, 0, 9900), 0);
  assert.equal(courierFeeIsFree(9900, 0), true);
});

test("an empty cart does not show free delivery", () => {
  assert.equal(deliveryIsFree(0, 0), false);
  assert.equal(deliveryAmountPaise(0, 0, 9900), 9900);
});

test("a normal threshold still charges delivery below the free-above amount", () => {
  assert.equal(deliveryIsFree(32000, 120000), false);
  assert.equal(deliveryAmountPaise(32000, 120000, 9900), 9900);
  assert.equal(deliveryAmountPaise(120000, 120000, 9900), 0);
  assert.equal(courierFeeIsFree(9900, 120000), false);
  assert.equal(courierFeeIsFree(0, 120000), true);
});

test("the server already quotes free delivery when the threshold is ₹0", () => {
  const quote = quoteCart({
    lines: [
      {
        kind: "variant",
        nameEn: "Nethili Karuvadu",
        nameTa: null,
        unitPricePaise: 32000,
        quantity: 1,
        taxRateBps: 0,
        couponEligible: true,
        variantId: 1,
        comboId: null,
        components: [],
      },
    ],
    coupon: null,
    discountCapPaise: 0,
    zone: { chargePaise: 9900, freeAbovePaise: 0 },
  });
  assert.equal(quote.deliveryPaise, 0);
  assert.equal(quote.totalPaise, 32000);
});
```

- [ ] **Step 2: Run the tests and confirm they fail**

From `web/`:

```bash
DATABASE_URL='postgresql://poc@/kumari_test?host=/opt/projects/kumari_fish/poc/.pgsock&port=5433' node --import tsx --test --test-concurrency=1 --test-force-exit tests/business/launch-safety.test.ts
```

Expected: FAIL because `web/src/lib/deliveryAmount.ts` does not exist.

- [ ] **Step 3: Write the helper**

Create `web/src/lib/deliveryAmount.ts`:

```typescript
/** Matches quoteCart: delivery is free when the item total meets the threshold, including ₹0. */
export function deliveryIsFree(subtotal: number, freeAbovePaise: number): boolean {
  return subtotal > 0 && subtotal >= freeAbovePaise
}

export function deliveryAmountPaise(
  subtotal: number,
  freeAbovePaise: number,
  deliveryChargePaise: number | null,
): number | null {
  if (deliveryChargePaise == null) return null
  if (deliveryIsFree(subtotal, freeAbovePaise)) return 0
  return deliveryChargePaise
}

export function courierFeeIsFree(chargePaise: number, freeAbovePaise: number): boolean {
  return chargePaise === 0 || freeAbovePaise === 0
}
```

- [ ] **Step 4: Use the helper on cart, checkout, and home**

In `cart-view.tsx` and `checkout-view.tsx`:
- Import `deliveryAmountPaise` and `deliveryIsFree` from `@/lib/deliveryAmount`.
- Delete the local `deliveryAmountPaise` functions.
- In each bill summary, show **Free** when `deliveryIsFree(subtotal, freeAbovePaise)` is true.
- Keep the “Free at ₹X+” note only when `freeAbovePaise > 0`.
- Keep a missing charge as “Calculated at checkout”.

In `cart-view.tsx`, also show `FreeDeliveryBanner` when the active free-above amount is ₹0 and the cart has items. The banner copy already treats `freeAbovePaise <= 0` as unlocked. Do not show the banner on an empty cart.

In `checkout-view.tsx`, import `courierFeeIsFree` and use it for both fee labels:

```typescript
  const courierFeeLabel = courierFeeIsFree(copy.courierChargePaise, copy.courierFreeAbovePaise)
    ? "Free"
    : copy.courierFreeAbovePaise > 0
      ? `${formatRupees(copy.courierChargePaise)} · Free above ${formatRupees(copy.courierFreeAbovePaise)}`
      : formatRupees(copy.courierChargePaise)
  const localFeeLabel = sampleLocal
    ? courierFeeIsFree(sampleLocal.chargePaise, sampleLocal.freeAbovePaise)
      ? "Free"
      : sampleLocal.freeAbovePaise > 0
        ? `${formatRupees(sampleLocal.chargePaise)} · Free above ${formatRupees(sampleLocal.freeAbovePaise)}`
        : formatRupees(sampleLocal.chargePaise)
    : "Zone delivery fee"
```

In `home-view.tsx`, when courier delivery is on and `courierFeeIsFree(copy.courierChargePaise, copy.courierFreeAbovePaise)` is true, show Free instead of the charge. Keep the existing free-above note only when the charge is above ₹0 and the free-above amount is above ₹0.

Do not change `quoteCart`, checkout, or settings.

- [ ] **Step 5: Run the focused tests, then the business tests and typecheck**

From `web/`:

```bash
DATABASE_URL='postgresql://poc@/kumari_test?host=/opt/projects/kumari_fish/poc/.pgsock&port=5433' node --import tsx --test --test-concurrency=1 --test-force-exit tests/business/launch-safety.test.ts
DATABASE_URL='postgresql://poc@/kumari_test?host=/opt/projects/kumari_fish/poc/.pgsock&port=5433' node --import tsx --test --test-concurrency=1 --test-force-exit tests/business/*.test.ts
npm run typecheck
```

Expected: the new tests pass, existing business tests pass, typecheck exits 0.

- [ ] **Step 6: Do not commit**

Leave the work uncommitted for review.

---

### Task 2: Late-payment message

**Files:**
- Create: `web/src/lib/orderStatusCopy.ts`
- Modify: `web/src/components/store/order-status-view.tsx`
- Modify: `web/tests/business/launch-safety.test.ts`

**Interfaces:**
- Consumes: `OrderStatusPayload.status`, `paymentStatus`, `channel`, and `orderId` from `web/src/server/orderLink.ts`. Do not add `needs_review` to the customer payload.
- Produces: `latePaidCancelDetail(orderId: number): string`
- `timelineForStatus` may keep its current signature if the view overrides the cancelled detail after calling it. If the signature changes, update the one call site in `order-status-view.tsx`.

A capture after the hold expires cancels the order, marks it Paid, and sets `needs_review`. Today `timelineForStatus("Cancelled")` always says “This order will not be delivered.” The bill line can still say “Paid online.” Unpaid cancelled orders already have their own message and must keep it.

- [ ] **Step 1: Write the failing tests**

Append to `web/tests/business/launch-safety.test.ts`:

```typescript
import { latePaidCancelDetail } from "../../src/lib/orderStatusCopy";
import { timelineForStatus } from "../../src/components/store/order-status-view";

test("a cancelled paid order tells the customer not to pay again", () => {
  const detail = latePaidCancelDetail(42);
  assert.match(detail, /order 42/i);
  assert.match(detail, /do not pay again/i);
  assert.match(detail, /shop will check/i);
  assert.doesNotMatch(detail, /will not be delivered/i);
});

test("an unpaid cancelled order still says it will not be delivered", () => {
  const timeline = timelineForStatus("Cancelled");
  assert.equal(timeline.kind, "stopped");
  if (timeline.kind === "stopped") {
    assert.equal(timeline.detail, "This order will not be delivered.");
  }
});
```

If importing the client view from a Node test fails, keep `timelineForStatus` where it is and test only `latePaidCancelDetail`. The view must still use that helper for a Cancelled + online + Paid order.

- [ ] **Step 2: Run the new tests and confirm they fail**

From `web/`:

```bash
DATABASE_URL='postgresql://poc@/kumari_test?host=/opt/projects/kumari_fish/poc/.pgsock&port=5433' node --import tsx --test --test-concurrency=1 --test-force-exit tests/business/launch-safety.test.ts
```

Expected: FAIL because `latePaidCancelDetail` does not exist.

- [ ] **Step 3: Write the copy helper and use it on the order page**

Create `web/src/lib/orderStatusCopy.ts`:

```typescript
export function latePaidCancelDetail(orderId: number): string {
  return `Payment for order ${orderId} arrived after this order ended. The shop will check it. Do not pay again.`
}
```

In `order-status-view.tsx`:
- Detect `cancelledPaid = order.status === "Cancelled" && order.channel === "online" && order.paymentStatus === "Paid"`.
- When `cancelledPaid` is true, the hero detail and the cancelled timeline detail both use `latePaidCancelDetail(order.orderId)`.
- Keep the cancelled title as “Order cancelled”.
- Keep the existing unpaid cancelled messages unchanged.
- Do not show Pay now, and do not say the order is confirmed.
- Leave the existing WhatsApp help button as it is.

- [ ] **Step 4: Run the focused tests, then the business tests and typecheck**

From `web/`:

```bash
DATABASE_URL='postgresql://poc@/kumari_test?host=/opt/projects/kumari_fish/poc/.pgsock&port=5433' node --import tsx --test --test-concurrency=1 --test-force-exit tests/business/launch-safety.test.ts
DATABASE_URL='postgresql://poc@/kumari_test?host=/opt/projects/kumari_fish/poc/.pgsock&port=5433' node --import tsx --test --test-concurrency=1 --test-force-exit tests/business/*.test.ts
npm run typecheck
```

Expected: all tests pass and typecheck exits 0.

- [ ] **Step 5: Do not commit**

Leave the work uncommitted for review. Do not push.

## Check after both tasks

- Compare cart and checkout with a ₹0 free-delivery threshold at about 390px and 1280px.
- Confirm a normal free-above amount still charges delivery below the threshold.
- Confirm a cancelled paid order page shows the new message and still shows Paid online on the bill.
- Stop for review. Do not push unless asked.
