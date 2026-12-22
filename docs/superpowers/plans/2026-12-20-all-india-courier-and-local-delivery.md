# Plan: All-India Courier (Default) + Optional Kanyakumari Local Direct Delivery

## Goal
Support two delivery modes across storefront, checkout, order status, and `/ops`:
1. **All-India Courier (default for any valid 6-digit Indian PIN `^[1-9][0-9]{5}$`):**
   - Prepaid online payment (Razorpay) only.
   - Flat courier charge with a free-shipping threshold configured in `settings` (`courier_charge_paise`, `courier_free_above_paise`, `courier_enabled`).
   - Collects Street Address, optional Landmark, **City**, **State**, and PIN.
   - No local delivery slot required (`slot_id` and `zone_id` are `NULL`).
   - Reuses existing order statuses (`PendingPayment -> Confirmed -> Packed -> OutForDelivery -> Delivered`), with optional `tracking_partner` and `tracking_number` entered by staff in `/ops/orders` and shown on `/[locale]/orders/[token]`.
2. **Local Direct Delivery (optional choice when the entered PIN matches a configured Kanyakumari zone in `localities`):**
   - Customer chooses their served locality and an open delivery slot.
   - Uses the zone's `charge_paise` and `free_above_paise`.
   - Supports Online (Razorpay) or Cash on Delivery (COD).

## Phase 1: Database Migration (`web/db/migrations/005_courier_delivery.sql`)
- `settings`:
  - `courier_enabled boolean NOT NULL DEFAULT true`
  - `courier_charge_paise bigint NOT NULL DEFAULT 9900 CHECK (courier_charge_paise >= 0)` (₹99 default, editable in `/ops/settings`)
  - `courier_free_above_paise bigint NOT NULL DEFAULT 120000 CHECK (courier_free_above_paise >= 0)` (Free above ₹1,200 default, editable in `/ops/settings`)
  - `courier_eta_text text NOT NULL DEFAULT 'Orders before 2 PM dispatch same day · 3–5 working days'`
- `orders`:
  - `ALTER COLUMN slot_id DROP NOT NULL`
  - `ALTER COLUMN zone_id DROP NOT NULL`
  - `delivery_mode text NOT NULL DEFAULT 'local' CHECK (delivery_mode IN ('local', 'courier'))`
  - `delivery_city text`
  - `delivery_state text`
  - `tracking_partner text`
  - `tracking_number text`
  - Add check constraint: local orders require `slot_id IS NOT NULL AND zone_id IS NOT NULL`; courier orders require `channel = 'online'`.
- Run `migrate:app` on both `kumari` and `kumari_test` (and update `reset.ts` if needed).

## Phase 2: Server Logic & APIs
1. **`web/src/server/checkout.ts`:**
   - Accept `deliveryMode?: "courier" | "local"` (default `"local"` for backwards compatibility in existing tests, or infer `"courier"` when `deliveryMode === "courier"`).
   - For `deliveryMode === "courier"`:
     - Verify `settings.courier_enabled === true`.
     - Enforce `channel === "online"` (reject COD with `DomainError("PAYMENT", "Courier orders require online prepaid payment.")`) and `online_payments_enabled === true`.
     - Validate 6-digit Indian PIN (`^[1-9][0-9]{5}$`), non-empty `streetAddress`, `city`, and `state`.
     - Price delivery using `{ chargePaise: settings.courier_charge_paise, freeAbovePaise: settings.courier_free_above_paise }`.
     - Skip `lockSlot` / `countSlotOrders`; hold expires at `now + online_hold_minutes`.
     - Insert order with `delivery_mode = 'courier'`, `slot_id = NULL`, `zone_id = NULL`, `delivery_city`, `delivery_state`.
   - For `deliveryMode === "local"`:
     - Keep existing `(locality, pin)` zone lookup, slot locking/capacity, and Online/COD behavior unchanged.
2. **`web/src/server/transitions.ts`:**
   - In `reacquireForReconfirm`: only check slot cutoff & capacity when `order.slot_id !== null`.
3. **`web/src/server/orderLink.ts`, `web/src/server/ops.ts`, `web/src/server/opsOrders.ts`, `web/src/server/opsSettings.ts`:**
   - Include `deliveryMode`, `deliveryCity`, `deliveryState`, `trackingPartner`, `trackingNumber` in `OrderStatusPayload` and `OpsOrder`.
   - Add `updateOrderTracking({ orderId, actor, trackingPartner, trackingNumber })` in `opsOrders.ts` + `action: "updateTracking"` in `POST /api/ops/orders`.
   - Add courier fields (`courierEnabled`, `courierChargePaise`, `courierFreeAbovePaise`, `courierEtaText`) to `readOpsSettings()` and `updateShopSettings()`.
   - Expose courier settings in `loadStore()` / `GET /api/delivery-check` so the PIN checker and checkout know whether courier is available and its fee/threshold.

## Phase 3: Storefront UI
1. **PIN Checker (`pin-check.tsx` & `store-shell.tsx`):**
   - Any valid 6-digit Indian PIN confirms **All-India Courier** (showing courier fee, free-above threshold, and ETA).
   - If the PIN also has local Kanyakumari localities, show **Courier (Default)** plus an optional **Local Direct Delivery** choice (with the locality picker).
   - Invalid (non-6-digit or starting with `0`) PINs show a clear validation error.
2. **Checkout (`checkout-view.tsx` & `checkout/page.tsx`):**
   - Show delivery mode selector when the PIN supports local direct delivery (**Courier — Default** vs **Local Direct Delivery**); otherwise show **All-India Courier**.
   - Courier mode: show **City** and **State** inputs, hide local delivery slots, lock payment to **Online (Razorpay)** (with a clear note if Razorpay keys/online payments are not yet turned on).
   - Local mode: keep locality + delivery slot + Online/COD options.
   - Live bill estimate reflects the selected mode's delivery fee & free-delivery threshold.
3. **Order Status (`order-status-view.tsx`):**
   - Show `All-India Courier` vs `Local Direct Delivery` badge, City/State for courier orders, and **Courier partner & tracking number** once staff enters it.
4. **Policies (`policies/page.tsx`):**
   - Update Delivery Policy and Freshness & Refunds sections to cover both All-India Courier (3–5 working days, prepaid only, vacuum-packed dry fish/oorugai, transit damage policy) and Kanyakumari Local Direct Delivery.

## Phase 4: Ops UI (`/ops/orders` & `/ops/settings`)
1. **`/ops/orders`:**
   - Show `Courier` / `Local` badge on order cards and City/State in the delivery address block.
   - Add an inline **Add / Edit Tracking** form (Courier Partner + Tracking Number) on courier orders so staff can record dispatch details.
2. **`/ops/settings`:**
   - In the **Shop Details** tab, add a **Courier Delivery (All-India)** card to edit `courierEnabled`, `courierChargePaise`, `courierFreeAbovePaise`, and `courierEtaText`.

## Phase 5: Verification
- Add business tests in `web/tests/business/courier.test.ts`:
  - Courier checkout succeeds for any valid 6-digit Indian PIN without a slot, prices with courier fee & free-above threshold, rejects COD, and rejects missing city/state.
  - Local direct checkout still requires locality + slot and allows COD.
  - `updateOrderTracking` saves tracking partner/number and surfaces on `readOrderByToken`.
- Run `npm run typecheck` and the full business test suite (`--test-force-exit`).
- Check `/en/checkout`, `/en/orders/[token]`, `/ops/orders`, and `/ops/settings` at ~390px and ~1280px.
