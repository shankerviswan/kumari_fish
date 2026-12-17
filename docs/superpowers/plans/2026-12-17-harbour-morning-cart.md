# Harbour Morning Cart Screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the storefront cart dialog with a Harbour Morning cart page (phone + desktop) that shows lines, free-delivery progress, bill summary, and a sticky checkout CTA, without changing checkout pricing authority or PIN+locality rules.

**Architecture:** Add `/[locale]/cart` with a `CartView` client component. Extend `CartItem` with display-only `pricePaise` and optional `imagePath` so progress and bill UI can update as quantities change; checkout continues to resolve prices on the server from cart keys. Point the sticky bar and header cart control at the cart page. Keep shared `StoreShell` chrome; do not rebuild checkout in this pass.

**Tech Stack:** Next.js App Router, existing `CartProvider` / `useCart`, `PinCheck`, `formatRupees`, Tailwind Harbour tokens, catalogue images under `web/public/catalogue`.

## Global Constraints

- Home and Product restyles are done; do not reopen them except to pass `pricePaise` / `imagePath` into `cart.add`.
- Phone reference: `design/design-reference/harbour_morning_cart/code.html`
- Desktop reference: `design/design-reference/harbour_morning_cart_desktop/code.html`
- Do not copy prototype HTML, Tailwind CDN, inline scripts, or remote Stitch photos.
- English launch only; no language switch.
- Confirm delivery only after served locality + PIN (`PinCheck`).
- No database / migration changes for this visual pass.
- Do not expand PIN coverage for India-wide delivery.
- Checkout / server remain authority for payable totals. Cart-line prices are display and free-delivery progress only.
- Free-delivery threshold and delivery charge come from zone / shell props (`freeAbovePaise`); do not hardcode prototype ₹599.
- Prefer catalogue fields; do not invent a second product DTO for cart lines beyond the small cart storage fields below.
- Names tied to what the UI shows (`CartLine`, `FreeDeliveryBanner`, `BillSummary`, `CartUpsells`).
- Replace the old cart dialog once the page works; do not leave it commented out.
- Record omissions in `design/harbour-morning-notes.md`.
- Check at ~390px and ~1280px, then stop for review.
- Do not commit unless the user asks.

## File map

| File | Role |
| --- | --- |
| `web/src/components/store/cart-context.tsx` | Add `pricePaise`, optional `imagePath` on `CartItem`; migrate localStorage safely |
| `web/src/components/store/cart-view.tsx` | New Harbour Morning cart page UI |
| `web/src/app/(frontend)/[locale]/cart/page.tsx` | Server page: load store copy + free-above; render `CartView` |
| `web/src/components/store/store-shell.tsx` | Sticky bar: total + link to cart/checkout; remove or thin Dialog |
| `web/src/components/store/home-view.tsx` | Pass `pricePaise` (+ image) on `cart.add` |
| `web/src/components/store/product-view.tsx` | Same for product + related adds |
| `design/harbour-morning-notes.md` | Cart omissions / behaviour |
| `AGENTS.md` | Already lists cart refs |

## Match vs omit

**Match**

- Title block (“Your Harbour Basket” or existing `nav.cart` + item count)
- Free-delivery progress banner from discounted item subtotal vs `freeAbovePaise`
- Line rows: image, name, size, line total, Remove, quantity stepper
- Empty state with browse CTA to `/${locale}`
- Inline PIN check (card tone) near summary
- Optional packing note field (local state; wire to checkout only if checkout already accepts a note — otherwise store in `sessionStorage` / cart context and document)
- Bill summary: item total, delivery (Free or charge), total payable (display estimate)
- Sticky bottom bar: estimated total + free-delivery hint + Proceed to checkout → `/${locale}/checkout`
- Desktop: two columns — lines (+ upsells) left; delivery/note/bill sticky right (`lg:grid-cols-[1fr_380px]`)

**Omit / defer**

- Prototype-only sticky cart header (shared shell stays)
- Curated “Add Before Checkout” upsells unless loaded from real catalogue siblings (same pattern as Product “Also in the shop”); if omitted, say so in notes
- Combo savings chip unless cart lines carry `comboSavingsPaise` (optional; can skip for first cart pass)
- GST / prototype FSSAI on cart footer (shell footer already shows settings)
- Claiming India-wide delivery
- Changing COD vs prepaid checkout rules (keep current checkout link label/behaviour)

**Behaviour unchanged**

- Cart keys stay `variant-${id}` and `combo-${id}`
- Checkout POST still resolves prices server-side from keys
- PIN + locality confirmation rules

---

### Task 1: Cart line prices for display

**Files:**
- Modify: `web/src/components/store/cart-context.tsx`
- Modify: `web/src/components/store/home-view.tsx` (all `cart.add` sites)
- Modify: `web/src/components/store/product-view.tsx` (purchase + related `cart.add`)

**Interfaces:**
- Produces:

```ts
export type CartItem = {
  key: string
  name: string
  sizeLabel: string
  quantity: number
  pricePaise: number
  imagePath?: string | null
}
```

- Consumes: existing `add(item, quantity)` callers must pass `pricePaise` (and `imagePath` when known)

- [ ] **Step 1: Extend `CartItem` and harden load**

When reading localStorage, drop lines missing a finite `pricePaise`, or treat missing as `0` and document that old carts may show ₹0 until re-added. Prefer filtering invalid lines so progress math stays sane:

```ts
const parsed = JSON.parse(saved) as CartItem[]
setItems(
  parsed.filter(
    (item) =>
      item
      && typeof item.key === "string"
      && item.quantity > 0
      && typeof item.pricePaise === "number"
      && Number.isFinite(item.pricePaise),
  ),
)
```

- [ ] **Step 2: Update every `cart.add` call site**

Home product/combo cards and Product purchase/related must pass `pricePaise: variant.pricePaise` (or combo `pricePaise`) and `imagePath: product.imagePath` (or combo image).

- [ ] **Step 3: Smoke**

Add Nethili from Home; confirm localStorage JSON includes `pricePaise`. No commit.

---

### Task 2: Cart page UI + shell bar

**Files:**
- Create: `web/src/components/store/cart-view.tsx`
- Create: `web/src/app/(frontend)/[locale]/cart/page.tsx`
- Modify: `web/src/components/store/store-shell.tsx`
- Modify: `design/harbour-morning-notes.md`

**Interfaces:**
- Consumes: `useCart`, `PinCheck`, `formatRupees`, `copy`, `freeAbovePaise`, optional `deliveryChargePaise` if already available from layout (if not, show delivery as “Calculated at checkout” until zone charge is plumbed — prefer passing charge from the same zone query the layout already uses for free-above)
- Produces: navigable cart page; sticky bar with estimate + checkout link

- [ ] **Step 1: Add cart page**

```tsx
// web/src/app/(frontend)/[locale]/cart/page.tsx
import { notFound } from "next/navigation"
import { CartView } from "@/components/store/cart-view"
import { loadStore, type Locale } from "@/server/catalogue"
// reuse the same zone free_above (and charge if available) pattern as [locale]/layout.tsx / home page

export default async function CartPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  if (locale !== "en" && locale !== "ta") notFound()
  const copy = await loadStore(locale as Locale)
  // load freeAbovePaise (+ chargePaise if layout already has it)
  return <CartView locale={locale} copy={copy} freeAbovePaise={freeAbovePaise} deliveryChargePaise={deliveryChargePaise} />
}
```

Mirror how `layout.tsx` / home page reads zone rows so cart uses the same free-above number.

- [ ] **Step 2: Implement `CartView`**

Helpers:

```ts
function cartSubtotalPaise(items: CartItem[]) {
  return items.reduce((sum, item) => sum + item.pricePaise * item.quantity, 0)
}
```

Layout (phone stack; desktop two-column from `lg`):

1. Back link to `/${locale}`
2. Title + item count
3. `FreeDeliveryBanner` — progress = min(100, round(subtotal / freeAbove * 100)); copy “Add ₹X more for free delivery” / “Free delivery unlocked!”
4. Empty state OR list of `CartLine` (image 4:5 thumb, name, size, line total, Remove → `setQuantity(key, 0)`, stepper)
5. `PinCheck` card + optional packing note input
6. Bill summary (item total, delivery display, total estimate)
7. Page-level checkout button on desktop aside; phone relies on sticky bar

Delivery display rules (document in notes if charge unknown):

- If `deliveryChargePaise` is available and subtotal >= freeAbove (and subtotal > 0): show Free
- Else if charge available: show `formatRupees(deliveryChargePaise)` and “Free at {freeAbove}+”
- Else: “Calculated at checkout”

Do not invent a fixed charge from the Stitch prototype.

Upsells: optional — if easy, pass 2 sellable catalogue products not already in cart (same as Product related). Otherwise omit and note.

- [ ] **Step 3: Update `StoreShell` sticky bar and remove Dialog**

When `cart.count > 0`:

- Show estimated total: `formatRupees(cartSubtotalPaise(items))` (delivery not required on the bar if charge is zone-dependent; optional short free-delivery hint)
- Primary button: link to `/${locale}/cart` labelled with existing `nav.viewCart` **or** turmeric “Proceed to checkout” linking to checkout only when already on cart — prefer bar → **cart page**, cart page sticky → **checkout**
- Header cart button: navigate to `/${locale}/cart` (or open cart page) instead of Dialog
- Delete the Dialog cart UI once the page works

Hide the shell sticky bar on the cart route if it would duplicate the cart page sticky checkout bar (detect via pathname or a prop). Prefer: on `/cart`, shell bar hidden; cart page owns sticky checkout CTA.

- [ ] **Step 4: Notes**

Update `design/harbour-morning-notes.md` Status + Left as they are for cart: display prices, omitted upsells if any, packing note persistence choice, shell dialog removed.

- [ ] **Step 5: Visual + behaviour check**

390px and 1280px against cart exports. Add / change qty / remove; free-delivery banner moves; empty state; checkout link opens checkout with same cart keys. No commit.

---

### Task 3: Review gate (no code unless fixes requested)

- [ ] **Step 1: Checklist**

| Area | Phone | Desktop |
| --- | --- | --- |
| Lines + stepper + remove | | |
| Free-delivery banner | | |
| PIN + locality | | |
| Bill estimate | | |
| Sticky checkout CTA | | |
| Empty state | | |
| Shell bar → cart (not old dialog) | | |

- [ ] **Step 2: Hand back**

Cart accepted → next plan is Harbour Morning checkout. Do not implement checkout restyle in this plan.

---

## Self-review

1. **Spec coverage:** Full-page cart, display prices, free-delivery progress, bill, sticky CTA, PIN, shell cleanup — Tasks 1–2. Review gate — Task 3.
2. **Placeholders:** None; upsells and packing-note persistence are explicit omit-or-implement choices.
3. **Types:** `CartItem.pricePaise` required after Task 1; callers updated in the same task.

## Execution handoff

Plan saved to `docs/superpowers/plans/2026-12-17-harbour-morning-cart.md`.

**Two execution options:**

1. **Subagent-Driven (recommended)** — fresh subagent per task, review between tasks  
2. **Inline Execution** — run tasks in this session with checkpoints  

Which approach?
