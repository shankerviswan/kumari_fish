# Harbour Morning Staff Ops Dashboard (Pass 1 & 2) Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the custom Harbour Morning staff dashboard at `/ops` using Payload's existing `Users` session cookie (`staffAuth.ts`) and transactional order-transition API (`POST /api/orders/transitions`):
- **Pass 1:** Staff Sign-In (`/ops/login`), shared Harbour Morning `OpsShell` navigation (`/ops`, `/ops/orders`, `/ops/products`, `/ops/settings`, Sign out), and **Admin Overview** (`/ops`) with live KPIs (pending confirmations, to pack, out for delivery, today's revenue, needs-review alerts, and low-stock variants).
- **Pass 2:** **Orders & Dispatch** (`/ops/orders`) showing the live order queue with status filter tabs, full customer + delivery address + locality + PIN + packing note + line items, one-tap WhatsApp customer link, and one-tap transactional transitions (`Confirm`, `Mark Packed`, `Out for Delivery`, `Mark Delivered`, `Cancel`) backed by `POST /api/orders/transitions`.

**Architecture:**
- Add `readStaffUser()` to `web/src/server/staffAuth.ts` (reads `headers()` from `next/headers`, returns `{ email, role } | null`). Protected `/ops` server pages call `readStaffUser()` and `redirect("/ops/login")` when null.
- Add `web/src/server/ops.ts` with clean read-only SQL queries for Overview KPIs + low-stock list + Orders & Dispatch list (joining `orders`, `slots`, `order_lines`, `variants`).
- All mutations on orders go strictly through our existing `POST /api/orders/transitions` route (never raw SQL updates from the client).
- Style everything in Harbour Morning tokens (`bg-background`, `bg-card`, `text-ink`, `border-border`, `bg-turmeric`, `bg-whatsapp`, `max-w-7xl`), matching `design/design-reference/v1/harbour_morning_admin_*`.

**Tech Stack:** Next.js App Router, React 19, Payload Auth (`Users` cookie), PostgreSQL 16, Tailwind v4 (Harbour Morning).

## Global Constraints

- Reuse Payload's `POST /api/users/login` and `POST /api/users/logout` — do not build a second auth system.
- All order state changes MUST go through `POST /api/orders/transitions`.
- Keep all existing storefront routes, migrations, and 20 business tests untouched and passing.
- Do not commit unless the user asks.

## File Map

| File | Role |
| --- | --- |
| `web/src/server/staffAuth.ts` | Add `readStaffUser(reqHeaders)` helper for Server Components |
| `web/src/server/ops.ts` | New server query module for Overview metrics, low-stock variants, and Orders & Dispatch list |
| `web/src/components/ops/ops-shell.tsx` | Shared Harbour Morning staff header/nav (`/ops`, `/ops/orders`, links to `/admin` & storefront, Sign out) |
| `web/src/app/(frontend)/ops/login/page.tsx` | Staff Sign-In page calling `POST /api/users/login` |
| `web/src/app/(frontend)/ops/page.tsx` | Protected Admin Overview page (`/ops`) with live KPIs, needs-review alerts, recent orders, low-stock alerts |
| `web/src/app/(frontend)/ops/orders/page.tsx` | Protected Orders & Dispatch server page (`/ops/orders`) |
| `web/src/components/ops/orders-dispatch-view.tsx` | Client Orders & Dispatch queue with status tabs, search, full delivery address/packing note, WhatsApp link, and one-tap transition buttons |

---

### Task 1: Server auth helper, `ops.ts` queries, `OpsShell`, `/ops/login`, and `/ops` Overview

- [ ] Add `readStaffUser(reqHeaders: Headers)` to `web/src/server/staffAuth.ts`.
- [ ] Create `web/src/server/ops.ts` exporting `readOpsOverview()` and `listOpsOrders()`.
- [ ] Create `web/src/components/ops/ops-shell.tsx` (Harbour Morning staff nav + Sign out button calling `POST /api/users/logout`).
- [ ] Create `web/src/app/(frontend)/ops/login/page.tsx` (Harbour Morning Staff Sign-In card calling `POST /api/users/login` → redirects to `/ops`, with link to `/admin` if first user hasn't been created yet).
- [ ] Create `web/src/app/(frontend)/ops/page.tsx` (Admin Overview: KPI cards, Needs Review callout, Recent Orders quick list, Low Stock variants).

---

### Task 2: Orders & Dispatch (`/ops/orders`)

- [ ] Create `web/src/components/ops/orders-dispatch-view.tsx` with:
  - Status filter pills (`All`, `PendingConfirmation`, `PendingPayment`, `Confirmed`, `Packed`, `OutForDelivery`, `Delivered`, `Cancelled`, `Needs Review`) with live counts
  - Search by order id, customer name, phone, PIN, or locality
  - Order cards showing: order `#`, status pill, payment mode & status, slot, customer name + phone + WhatsApp button, full delivery address (`streetAddress`, `landmark`, `deliveryLocality`, `deliveryPin`), `packingNote` if present, line items with `sizeLabel` + quantity + line total, and frozen `totalPaise`
  - One-tap valid next-step buttons calling `POST /api/orders/transitions` (`Confirm`, `Mark Packed`, `Out for Delivery`, `Mark Delivered`, `Cancel` with confirmation) + `router.refresh()` + inline error banner if a transition is rejected by domain rules.
- [ ] Create `web/src/app/(frontend)/ops/orders/page.tsx` (protected server page loading `listOpsOrders()` and rendering `OpsShell` + `OrdersDispatchView`).

---

### Task 3: Verification & review gate

- [ ] Run `npm run typecheck` and verify `/ops/login` returns HTTP 200 and `/ops` redirects unauthenticated users to `/ops/login`.
- [ ] Stop for your review on `/ops/login`, `/ops`, and `/ops/orders` (390px and 1280px).
