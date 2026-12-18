# Razorpay Prepaid Checkout & Webhook Wiring Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wire the already-built `razorpay.ts` and `payments.ts` server primitives into HTTP routes and the storefront UI so customers can pay online via Razorpay (UPI / Cards / Netbanking) with signed webhook confirmation, while keeping COD working and gracefully hiding online payment if Razorpay env keys are absent.

**Architecture:**
- Keep `web/src/server/razorpay.ts` and `web/src/server/payments.ts` as the single authority. Browser return never confirms payment — only `POST /api/webhooks/razorpay` with a valid HMAC signature transitions `PendingPayment` → `Confirmed`.
- `POST /api/checkout` accepts `paymentMode: "COD" | "ONLINE"`. For `"ONLINE"`, it creates the `PendingPayment` order, calls `createRazorpayOrder`, attaches the gateway order ID via `attachGatewayOrder`, and returns the Razorpay modal parameters (`keyId`, `orderId`, `amountPaise`).
- `CheckoutView` shows the Razorpay option when `onlinePaymentEnabled` is true (derived on the server from `RAZORPAY_KEY_ID` + `RAZORPAY_KEY_SECRET`), opens Razorpay Checkout JS, and redirects to `/[locale]/orders/[token]` on completion/dismissal.
- `OrderStatusView` gently polls `router.refresh()` while `status === "PendingPayment"` so the page flips to `Confirmed` as soon as the webhook lands.

**Tech Stack:** Next.js App Router, React 19, TypeScript, Razorpay Checkout JS (`https://checkout.razorpay.com/v1/checkout.js`), PostgreSQL 16, Node test runner (`tests/business/*.test.ts`).

## Global Constraints

- Never mark an order Paid from the browser callback; only the signed webhook confirms payment.
- Server remains the authority for payable totals and stock/slot holds.
- Do not hardcode any Razorpay keys or secrets; read `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` from `process.env`.
- Keep COD working identically when `onlinePaymentEnabled` is false or when the customer chooses COD.
- Do not commit unless the user asks.

## File Map

| File | Role |
| --- | --- |
| `web/src/app/api/webhooks/razorpay/route.ts` | New `POST` route: reads raw body + `x-razorpay-signature`, calls `handleWebhook()` |
| `web/src/app/api/checkout/route.ts` | Support `paymentMode: "ONLINE"` → `createRazorpayOrder` + `attachGatewayOrder` + return `razorpay` payload |
| `web/src/app/(frontend)/[locale]/checkout/page.tsx` | Pass `onlinePaymentEnabled` boolean from server env to `CheckoutView` |
| `web/src/components/store/checkout-view.tsx` | Show Razorpay + COD payment selector when enabled; load Razorpay Checkout JS and open modal for `ONLINE` |
| `web/src/components/store/order-status-view.tsx` | Auto-refresh (`router.refresh()`) briefly while `status === "PendingPayment"` so webhook confirmation appears live |
| `web/tests/business/milestone.test.ts` | Add test covering webhook route / `attachGatewayOrder` + signed `handleWebhook` confirmation flow |
| `design/harbour-morning-notes.md` | Mark Razorpay prepaid checkout wired (noting env keys needed for live/test Razorpay) |

---

### Task 1: Webhook API route & Checkout API `ONLINE` wiring

**Files:**
- Create: `web/src/app/api/webhooks/razorpay/route.ts`
- Modify: `web/src/app/api/checkout/route.ts`
- Modify: `web/tests/business/milestone.test.ts`

- [ ] **Step 1: Create `web/src/app/api/webhooks/razorpay/route.ts`**
  - Read `rawBody = await request.text()` and `signature = request.headers.get("x-razorpay-signature") ?? ""`.
  - Read `secret = process.env.RAZORPAY_WEBHOOK_SECRET`. If missing, return `503` JSON `{ code: "WEBHOOK_SECRET_MISSING", message: "Razorpay webhook secret is not configured." }`.
  - Call `handleWebhook(rawBody, signature, secret)` and return `200` JSON with the result.
  - Catch `DomainError` and return `400` JSON `{ code: error.code, message: error.message }`.
- [ ] **Step 2: Update `web/src/app/api/checkout/route.ts`**
  - When `paymentMode === "ONLINE"`:
    - Check `process.env.RAZORPAY_KEY_ID` and `process.env.RAZORPAY_KEY_SECRET` before/around `createRazorpayOrder(order.totalPaise, order.orderNumber)`.
    - Call `attachGatewayOrder(order.orderId, rzpOrder.id)`.
    - Return `201` JSON `{ ...order, razorpay: { keyId: process.env.RAZORPAY_KEY_ID, orderId: rzpOrder.id, amountPaise: rzpOrder.amount } }`.
- [ ] **Step 3: Run `npm run typecheck` and `npm test`** (outside sandbox).

---

### Task 2: Checkout UI Razorpay selector & Order Status `PendingPayment` polling

**Files:**
- Modify: `web/src/app/(frontend)/[locale]/checkout/page.tsx`
- Modify: `web/src/components/store/checkout-view.tsx`
- Modify: `web/src/components/store/order-status-view.tsx`
- Modify: `design/harbour-morning-notes.md`

- [ ] **Step 1: Pass `onlinePaymentEnabled` from `checkout/page.tsx`**
  - `const onlinePaymentEnabled = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET)`
- [ ] **Step 2: Update `CheckoutView`**
  - Add `onlinePaymentEnabled?: boolean` prop.
  - Add `paymentMode` state (`"ONLINE"` or `"COD"`, defaulting to `"COD"` when `!onlinePaymentEnabled`).
  - Render a clean Harbour Morning payment radio group when `onlinePaymentEnabled` is true (UPI / Cards / Netbanking via Razorpay, or Cash on Delivery); keep the existing COD-only card when false.
  - For `ONLINE` submit: load `https://checkout.razorpay.com/v1/checkout.js` lazily, open `new window.Razorpay({ key, amount, currency: "INR", name: copy.brandName, order_id, prefill: { name, contact: phone }, handler: () => { cart.clear(); router.push(...) }, modal: { ondismiss: () => { cart.clear(); router.push(...) } } }).open()`.
- [ ] **Step 3: Auto-refresh on `PendingPayment` in `OrderStatusView`**
  - When `order.status === "PendingPayment"`, run a `useEffect` interval calling `router.refresh()` every 4 seconds (up to 8 times) so webhook confirmation updates the screen automatically without manual reload.
- [ ] **Step 4: Update `design/harbour-morning-notes.md`** and run `npm run typecheck`.

---

### Task 3: Verification & review gate

- [ ] Run `npm run typecheck` and `npm test` (outside sandbox) — all tests pass.
- [ ] Stop for your review (and note which env vars to set in `web/.env` when you want to test with Razorpay test keys: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`).
