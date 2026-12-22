# Harbour Morning Checkout Screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle the storefront checkout page to match the Harbour Morning phone and desktop exports, keeping the existing COD `POST /api/checkout` contract (lines, name, phone, pin, locality, slot) and server-priced totals.

**Architecture:** Rebuild `CheckoutView` layout only. Reuse cart display prices for an order summary estimate; keep submitting cart keys to the API. Slot choice becomes Harbour-style chips from the existing `slots` query. PIN + locality stay required (same delivery rules as cart/Home). Success continues to redirect to `/[locale]/orders/[token]` — do not embed the Stitch thank-you as a second confirmation system. Hide the shell cart bar on `/checkout` like `/cart`.

**Tech Stack:** Next.js App Router, `CheckoutView` client component, `useCart`, existing checkout API, Tailwind Harbour tokens, optional zone charge/free-above for estimate (same pattern as cart page).

## Global Constraints

- Home, Product, and cart restyles are done; do not reopen them except to hide the shell bar on checkout.
- Phone reference: `design/design-reference/harbour_morning_checkout/code.html`
- Desktop reference: `design/design-reference/harbour_morning_checkout_desktop/code.html`
- Do not copy prototype HTML, Tailwind CDN, inline scripts, or remote Stitch photos.
- English launch only; no language switch.
- Confirm delivery only after served locality + PIN.
- No database / migration changes for this visual pass.
- Do not expand PIN coverage for India-wide delivery.
- Payment behaviour stays as today: `channel: "cod"` via current API. Do not wire Razorpay/UPI/card in this pass.
- Server remains authority for payable totals; cart `pricePaise` is display-only on the summary.
- Names tied to what the UI shows (`OrderSummary`, `ContactFields`, `SlotChips`, `PaymentChoice`, `PlaceOrderBar`).
- Replace old checkout markup; do not leave it commented out.
- Record omissions in `design/harbour-morning-notes.md`.
- Check at ~390px and ~1280px, then stop for review.
- Do not commit unless the user asks.

## File map

| File | Role |
| --- | --- |
| `web/src/components/store/checkout-view.tsx` | Rebuild Harbour Morning checkout form + summary |
| `web/src/app/(frontend)/[locale]/checkout/page.tsx` | Pass `freeAbovePaise` / `deliveryChargePaise` if needed for estimate |
| `web/src/components/store/store-shell.tsx` | Hide shell cart bar on `/checkout` (and keep `/cart` hide) |
| `design/harbour-morning-notes.md` | Checkout omissions vs export |
| `AGENTS.md` | Already lists checkout refs |

Do not change `web/src/app/api/checkout/route.ts` or `web/src/server/checkout.ts` in this visual pass.

## Match vs omit

**Match**

- Back link to cart (`/${locale}/cart`)
- Title “Checkout”
- Collapsible or always-visible order summary from cart lines (qty × name, size, display line total)
- Contact: full name, WhatsApp/mobile
- Delivery: PIN + locality select (required; load localities like today). Do not use PIN-alone “we deliver”
- Slot selection as chips/cards from DB `slots` (id + name), not a bare native select only
- Payment section showing **Cash on delivery** as the only available method (selected). No working UPI/card toggles
- Display bill estimate: item subtotal from cart `pricePaise`; delivery Free / charge / “Calculated at checkout” using same zone rules as cart
- Sticky phone Place Order bar with estimate + submit; desktop sticky aside with Place Order
- Empty cart state → link back to shop
- Error alert from API; disable submit while pending or when no slots / no locality

**Omit (note in harbour-morning-notes)**

- Shop pickup fulfillment mode (API is delivery + locality + slot only)
- UPI / Card / Netbanking payment options that change `channel` (prepaid is a later pass)
- Street address field (RELEASE wants it later; current API/DB do not accept address — do not fake-send it)
- Packing note (still `sessionStorage` only; API does not accept it)
- In-page “Thank you / order confirmed” block (app redirects to order status token page)
- Prototype sticky brand header (shared `StoreShell` stays)
- GST line / prototype FSSAI on checkout

**Behaviour unchanged**

- `POST /api/checkout` body: `lines` from cart keys, `phone`, `customerName`, `locality`, `pin`, `slotId`, server sets `channel: "cod"`
- On success: clear cart quantities, `router.push(/${locale}/orders/${token})`
- Slot list from `slots WHERE cutoff_at > now()`

---

### Task 1: Restyle CheckoutView + hide shell bar on checkout

**Files:**
- Modify: `web/src/components/store/checkout-view.tsx`
- Modify: `web/src/app/(frontend)/[locale]/checkout/page.tsx`
- Modify: `web/src/components/store/store-shell.tsx`
- Modify: `design/harbour-morning-notes.md`

**Interfaces:**
- Consumes: `useCart` (`items` with `pricePaise`), `slots: { id, name }[]`, `copy`, optional `freeAbovePaise`, `deliveryChargePaise`
- Produces: Harbour layout; same submit payload as today

- [ ] **Step 1: Pass zone figures into checkout page**

Mirror cart page zone query:

```ts
getPool().query<{ free_above_paise: number; charge_paise: number }>(
  "SELECT free_above_paise, charge_paise FROM zones ORDER BY id LIMIT 1",
)
```

Pass into `CheckoutView` as `freeAbovePaise` and `deliveryChargePaise`.

- [ ] **Step 2: Rebuild `CheckoutView` layout**

Structure sketch:

```tsx
<main className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-5 md:px-6 md:py-8">
  <Link href={`/${locale}/cart`}>← Cart</Link>
  <h1 className="font-heading text-2xl font-bold text-ink lg:text-3xl">Checkout</h1>

  {cart.items.length === 0 ? (
    /* empty → shop */
  ) : (
    <form onSubmit={onSubmit} className="grid items-start gap-6 lg:grid-cols-[1fr_380px] lg:gap-8">
      <div className="flex flex-col gap-4">
        {/* Order summary (lines + display totals) */}
        {/* 1. Contact: name, phone */}
        {/* 2. Deliver to: pin, locality select (required) */}
        {/* 3. Delivery slot chips */}
        {/* 4. Payment: single COD card selected */}
        {message ? <p role="alert">…</p> : null}
      </div>
      <aside className="… lg:sticky lg:top-20">
        {/* Bill estimate + desktop Place Order submit */}
      </aside>
      {/* Phone sticky Place Order bar (lg:hidden) */}
    </form>
  )}
</main>
```

Rules:

- Keep existing `loadLocalities` / locality required before submit.
- Slot UI: map `slots` to buttons with `aria-pressed`; store `slotId` as string of numeric id.
- Payment: one selected COD tile; do not POST other channels.
- Subtotal helper: reuse cart’s `pricePaise * quantity` sum. Delivery display same rules as cart.
- Sticky bar / aside submit buttons are `type="submit"` (or call the same handler). Disable when `pending`, `slots.length === 0`, or no locality.
- Replace unused shadcn-only layout if it fights Harbour styling; keep accessible labels and min 44px targets.
- Do not change the success redirect or cart clear.

- [ ] **Step 3: Hide shell cart bar on checkout**

In `store-shell.tsx`, treat `/checkout` like `/cart` for hiding the sticky cart bar (pathname check). Header cart may still link to `/cart`.

- [ ] **Step 4: Update notes**

Document: COD-only payment UI; no pickup; no street address; no in-page thank-you; estimate vs server total; packing note still not sent.

- [ ] **Step 5: Smoke**

With items in cart: open `/en/checkout` at ~390 and ~1280. Fill name, phone, PIN + locality, pick slot, place order → lands on order status. Empty cart shows browse link. Shell bar hidden on checkout. No commit.

---

### Task 2: Review gate (no code unless fixes requested)

- [ ] **Step 1: Checklist**

| Area | Phone | Desktop |
| --- | --- | --- |
| Summary lines + estimate | | |
| Name / phone | | |
| PIN + locality required | | |
| Slot chips | | |
| COD-only payment | | |
| Sticky / aside Place Order | | |
| Empty cart | | |
| Success → order token page | | |
| Shell bar hidden | | |

- [ ] **Step 2: Hand back**

Checkout accepted → Harbour Morning storefront visual pass is complete for Home → Product → Cart → Checkout. Order status / admin screens are out of this plan unless a separate plan is requested.

---

## Self-review

1. **Spec coverage:** Layout match, COD-only, PIN+locality, slots, estimate, shell hide, notes, 390/1280 — Task 1. Human gate — Task 2.
2. **Placeholders:** None; omissions are explicit.
3. **API:** Submit body unchanged; no checkout server edits.

## Execution handoff

Plan saved to `docs/superpowers/plans/2026-12-17-harbour-morning-checkout.md`.

**Two execution options:**

1. **Subagent-Driven (recommended)** — fresh subagent per task, review between tasks  
2. **Inline Execution** — run tasks in this session with checkpoints  

Which approach?
