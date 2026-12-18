# Harbour Morning Order Status Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle `/[locale]/orders/[token]` to match the Harbour Morning order confirmation & status exports, using real order data from the token link, without changing order state transitions or the token security model.

**Architecture:** Expand `readOrderByToken` to return fields already stored on `orders` / `order_lines` / slots (no schema migration). Build an `OrderStatusView` client or server component that shows hero, status timeline derived from `order.status`, delivery/payment summary, line items, and actions (continue shopping, WhatsApp, optional copy-link). Keep invalid/expired token errors. Shared `StoreShell` stays; hide cart bar on this route like cart/checkout.

**Tech Stack:** Next.js App Router, existing `order_tokens` + `readOrderByToken`, `formatRupees`, Harbour Tailwind tokens, `loadStore` for WhatsApp / brand copy.

## Global Constraints

- Home → checkout Harbour restyles are done and committed; do not reopen them except shell pathname hide for `/orders`.
- Phone reference: `design/design-reference/harbour_morning_order_confirmation_status/code.html`
- Desktop reference: `design/design-reference/harbour_morning_order_confirmation_status_desktop/code.html`
- Do not copy prototype HTML, CDN, scripts, or remote Stitch photos.
- English launch only.
- No database / migration changes. Reading extra existing columns is allowed.
- Do not change order transition APIs or token hashing.
- Names tied to UI (`OrderStatusHero`, `OrderTimeline`, `OrderLines`, `OrderActions`).
- Record omissions in `design/harbour-morning-notes.md`.
- Check at ~390px and ~1280px, then stop for review.
- Do not commit unless the user asks.

## File map

| File | Role |
| --- | --- |
| `web/src/server/orderLink.ts` | Widen `readOrderByToken` return shape |
| `web/src/components/store/order-status-view.tsx` | New Harbour Morning status UI |
| `web/src/app/(frontend)/[locale]/orders/[token]/page.tsx` | Load store + order; render view |
| `web/src/components/store/store-shell.tsx` | Hide cart bar on `/orders` |
| `design/harbour-morning-notes.md` | Status + omissions |

## Match vs omit

**Match**

- Thank-you hero with check icon, Order #id chip, first-name greeting when `customerName` exists
- WhatsApp update line using order phone + settings WhatsApp link
- Status timeline with steps mapped from real `order.status` (done / current / upcoming)
- Delivery & payment cards: customer, locality/PIN if available, slot name, channel + total
- Items ordered from `order_lines` (qty × name, size/meta, line total)
- Actions: Continue shopping → `/${locale}`; Help on WhatsApp → `wa.me/{whatsappE164}`
- Desktop: hero banner + two-column body (timeline/details | items) per export
- Invalid / expired token alert state

**Omit**

- Fake tracking URLs / “tracking link shared” copy unless data exists
- Street address (not stored on orders yet)
- Rating / report-a-problem (later release)
- Prototype-only sticky header (shell stays)

**Timeline mapping (document in code comment)**

Use four customer-facing steps. Map existing statuses into done/current/upcoming without inventing new DB states. Example:

1. Order placed — done once any live order is shown  
2. Confirmed / packing — current for `AwaitingConfirmation` / `Confirmed` / packing-like statuses; done once past packing  
3. Out for delivery — current for dispatch statuses; done after delivered  
4. Delivered — current/done for `Delivered`; cancelled/failed show a clear banner instead of a fake happy path  

Exact status strings must be read from `docs/STATE_TRANSITIONS.md` / seed and mapped in one helper `timelineForStatus(status)`.

---

### Task 1: Widen order-by-token payload + Harbour UI

**Files:** as in file map above.

**Interfaces:**
- Produces (illustrative):

```ts
type OrderStatusPayload = {
  orderId: number
  status: string
  paymentStatus: string
  totalPaise: number
  expiresAt: Date
  customerName: string | null
  phone: string | null
  channel: string | null
  pin: string | null
  locality: string | null
  slotName: string | null
  lines: { nameEn: string; nameTa: string | null; quantity: number; lineTotalPaise: number; sizeLabel: string | null }[]
}
```

Adjust field names to match real columns (`order_lines` snapshots). If PIN/locality are not on `orders`, omit those tiles and note it.

- [ ] **Step 1: Extend `readOrderByToken`**

Join `orders` + `slots` + `order_lines`. Keep token hash + expiry checks. Return English-first line names; show `nameTa` as secondary when present.

- [ ] **Step 2: Build `OrderStatusView`**

Hero, timeline, details, lines, actions. English UI strings hardcoded or from `copy` where keys exist. Invalid state: keep alert + back to shop.

- [ ] **Step 3: Wire page + hide shell bar on `/orders`**

Pass `copy` from `loadStore`. Pathname hide like cart/checkout.

- [ ] **Step 4: Notes**

Update status: order status in progress/done; list omissions (no street address, etc.).

- [ ] **Step 5: Smoke**

Open a real token from a recent COD order (or place one). 390 + 1280. Invalid token path. No commit.

---

### Task 2: Review gate

- [ ] Checklist vs Stitch exports; hand back for accept.

---

## Execution handoff

Plan: `docs/superpowers/plans/2026-12-17-harbour-morning-order-status.md`.

Proceeding with **subagent-driven** execution unless blocked.
