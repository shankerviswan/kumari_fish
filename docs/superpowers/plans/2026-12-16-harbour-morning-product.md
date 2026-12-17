# Harbour Morning Product Screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle the storefront Product detail page to match the Harbour Morning phone and desktop exports, without changing catalogue, pricing, stock, cart, or PIN+locality behaviour.

**Architecture:** Rebuild `ProductView` layout only. Keep `StoreShell` for header, delivery strip, ticker, footer, and cart bar. Reuse existing `ProductDetail` / `ProductCard` fields (`name`, `altName`, variants, ingredients, salt, shelf, prepare, packing). One catalogue image (no multi-photo gallery table). Map detail fields into attribute tiles and accordions; omit prep-style chips, cooking video, and invented pairing until data exists.

**Tech Stack:** Next.js App Router, React client components, existing Tailwind tokens (`ink`, `turmeric`, `card`, `border`, `destructive`), `PinCheck`, `useCart`, catalogue SVGs in `web/public/catalogue`.

## Global Constraints

- Home is already restyled; do not reopen Home unless a shared shell bug blocks Product.
- Phone reference: `design/design-reference/harbour_morning_product_detail/code.html`
- Desktop reference: `design/design-reference/harbour_morning_product_detail_desktop/code.html`
- Do not copy prototype HTML, Tailwind CDN, inline scripts, or remote Stitch photos.
- English launch only; no language switch.
- Confirm delivery only after served locality + PIN (reuse `PinCheck`).
- No database / migration changes for this visual pass.
- Do not expand PIN coverage for India-wide delivery.
- Prefer catalogue fields already returned; do not invent a second product DTO.
- Names tied to what the UI shows (`SizeChips`, `AttributeGrid`, `PurchaseBox`, `RelatedProducts`).
- Replace old Product markup; do not leave it commented out.
- Record intentional omissions in `design/harbour-morning-notes.md`.
- Check at ~390px and ~1280px, then stop for review.
- Do not commit unless the user asks.

## File map

| File | Role |
| --- | --- |
| `web/src/components/store/product-view.tsx` | Rebuild Product layout and local helpers |
| `web/src/app/(frontend)/[locale]/products/[slug]/page.tsx` | Optionally pass other catalogue products for “Also in the shop” |
| `design/harbour-morning-notes.md` | Document Product omissions vs export |
| `AGENTS.md` | Already points at Product refs (no further change unless paths move) |

Shared (do not restyle unless broken): `store-shell.tsx`, `pin-check.tsx`, `cart-context`, `catalogue.ts`.

## Match vs omit

**Match**

- Back to shop link under the shared header
- 4:5 hero image; sold-out stamp + muted image when every variant is sellable ≤ 0
- Category/label chip, bilingual title (`name` + `altName`), summary
- Attribute tiles from real detail fields that exist (shelf life, packing, salt, ingredients — only when non-null)
- Pack size chips with size + price; show ₹ / 100g when grams parse from `sizeLabel`
- Compact delivery check near purchase (`PinCheck`, card tone)
- Purchase box: price + size line; Add to cart / quantity stepper; sold-out → WhatsApp “notify me” link
- Accordions for existing detail sections (ingredients, salt, shelf, prepare, packing)
- Desktop: image column sticky-ish (`lg:sticky lg:top-20`); two-column hero `lg:grid-cols-[minmax(0,460px)_1fr]`

**Omit (note in harbour-morning-notes)**

- Multi-image gallery / thumbnails (single `imagePath` only)
- Prototype “quick product switcher” tabs
- Cleaning / prep preference chips (no catalogue field; still undecided in design README)
- Hardcoded “Drying / Origin” attribute rows unless they already exist as text in detail fields
- Usual / crossed-out price
- Cooking video
- “Pairs Well With” as curated pairing — optional substitute: other in-stock products titled “Also in the shop” (not “pairs with”)
- Duplicate prototype-only sticky header (shared `StoreShell` header stays)

**Behaviour unchanged**

- `cart.add` / `cart.setQuantity` with `variant-${id}` keys
- Sold-out sizes disabled
- Cut-off line if `cutoffAt` present
- WhatsApp uses `copy.whatsappE164`

---

### Task 1: Rebuild Product hero and purchase column

**Files:**
- Modify: `web/src/components/store/product-view.tsx`
- Modify: `design/harbour-morning-notes.md` (Product omissions section)

**Interfaces:**
- Consumes: `ProductDetail` (`name`, `altName`, `summary`, `label`, `imagePath`, `variants`, detail strings, `cutoffAt`), `StoreCopy`, `useCart`, `PinCheck`, `formatRupees`
- Produces: Restyled `ProductView` with helpers `gramsFromLabel`, `productSoldOut`, `SizeChips`, `PurchaseBox`, `AttributeGrid` (same file unless it grows unwieldy)

- [ ] **Step 1: Read the two product exports and current `product-view.tsx`**

Confirm sections: gallery → title → attributes → sizes → delivery → purchase → accordions → related. Note shared shell already wraps the page via `[locale]/layout.tsx`.

- [ ] **Step 2: Replace the Product main layout**

Structure (keep client component; remove unused shadcn ToggleGroup/Badge if no longer needed):

```tsx
<main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-5 md:gap-8 md:px-6 md:py-8">
  <Link href={`/${locale}`} className="inline-flex min-h-11 items-center text-sm font-bold text-ink">
    {text["product.back"]}
  </Link>

  <section className="grid items-start gap-6 lg:grid-cols-[minmax(0,460px)_1fr] lg:gap-10">
    {/* Image column */}
    <div className="flex flex-col gap-3 lg:sticky lg:top-20">
      <div className="relative aspect-[4/5] overflow-hidden rounded-2xl border-2 border-border bg-muted">
        <img
          src={product.imagePath ?? "/catalogue/nethili.svg"}
          alt={product.name}
          className={productSoldOut ? "h-full w-full object-cover opacity-40 grayscale" : "h-full w-full object-cover"}
        />
        {productSoldOut ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-muted/35 p-3">
            <span className="rounded-full border-2 border-card bg-destructive px-4 py-1.5 text-xs font-bold tracking-wider text-card uppercase">
              Sold out
            </span>
          </div>
        ) : null}
      </div>
    </div>

    {/* Details column: chips, title, altName, summary, attributes, sizes, PinCheck, PurchaseBox, accordions */}
  </section>
</main>
```

Rules:

- `productSoldOut` = every variant `sellable <= 0` (or no variants).
- Title: `product.name`; under it `product.altName` when present.
- Label chip from `product.label` (and/or category slug display if already used elsewhere — do not invent Tamil category strings).
- Size chips: selected turmeric fill; disabled + line-through when `sellable <= 0`; show `sizeLabel` and `formatRupees(pricePaise)`.
- Parse grams with the same `/(\d+)\s*g/i` helper as Home; show `formatRupees(Math.round((pricePaise / grams) * 100)) / 100g` next to “Select pack size”.
- Keep quantity state as today **or** mirror Home: when cart already has this variant, show stepper that updates cart quantity (prefer Home pattern for consistency). If switching to cart-linked stepper, remove the separate pre-add quantity counter and use `cart.add(..., 1)` then stepper — document the choice in notes if you keep the old quantity-then-add pattern because Product copy shows a line total.
- Sold out purchase box: dashed destructive border; WhatsApp link  
  `https://wa.me/${copy.whatsappE164}?text=...notify me when ${product.name} (${variant.sizeLabel}) is back...`
- In stock empty cart line: “Add to cart” (use `product.add` / existing copy keys; hardcoded English “Add to cart” only if ui_string is awkward — prefer existing keys).
- Inline `PinCheck` with default card tone (shell strip remains). Do not change PIN API rules.

Attribute tiles: only from real fields, e.g.

```tsx
const attributes = [
  product.shelfLife ? { label: text["product.shelf"], value: product.shelfLife } : null,
  product.saltNote ? { label: text["product.salt"], value: product.saltNote } : null,
  product.packingNotes ? { label: text["product.packing"], value: product.packingNotes } : null,
].filter(Boolean)
```

If a value is long, truncate in the tile and leave the full text in the accordion. Skip the grid when empty.

Accordions: keep existing sections list (ingredients, salt, shelf, prepare, packing) with Harbour Morning card styling (`rounded-xl border border-border bg-card`), not the prototype’s two fixed titles unless you map cooking tip → `howToPrepare` and delivery guarantee → short copy using `home.freeAbove` + `freeAbovePaise` **only if** `freeAbovePaise` is passed in. Prefer not to invent delivery guarantee copy; keep detail accordions from DB.

- [ ] **Step 3: Update `design/harbour-morning-notes.md` Product section**

Add under Left as they are / Product:

- Single image (no gallery)
- No prep/cleaning chips
- No curated “Pairs Well With”; optional “Also in the shop” from other catalogue products
- No usual price / video
- Inline PIN still requires locality after Check
- Product uses shared shell header (not prototype contextual header)

- [ ] **Step 4: Visual check Task 1**

Run Postgres + `npm run dev` if needed. Open a real product URL e.g. `http://localhost:3000/en/products/<slug>`.

At 390px and 1280px confirm: back link, 4:5 image, bilingual title, size chips, purchase box, accordions; sold-out stamp if a fully unavailable product exists.

- [ ] **Step 5: Stop if layout is wrong; otherwise continue to Task 2**

No commit unless the user asks.

---

### Task 2: Related products strip (optional catalogue siblings)

**Files:**
- Modify: `web/src/app/(frontend)/[locale]/products/[slug]/page.tsx`
- Modify: `web/src/components/store/product-view.tsx`

**Interfaces:**
- Consumes: `listCatalogue(locale)` → `products: ProductCard[]`
- Produces: `ProductView` prop `related: ProductCard[]` (exclude current id; prefer sellable variants; max 2–4)

- [ ] **Step 1: Load siblings in the page**

```tsx
const [{ products }, copy, product] = await Promise.all([
  listCatalogue(locale as Locale),
  loadStore(locale as Locale),
  getProduct(slug, locale as Locale),
])
// ...
const related = products.filter((item) => item.id !== product.id).slice(0, 4)
return <ProductView locale={locale} copy={copy} product={product} related={related} />
```

- [ ] **Step 2: Render “Also in the shop”**

Horizontal/simple cards: image, name, first sellable price, Add / stepper using the same cart keys as Home. Do **not** label the section “Pairs Well With” unless real pairing data exists.

If `related` is empty, omit the section.

- [ ] **Step 3: Check at 390px and 1280px**

Confirm related cards do not break the purchase column; Add updates the shared cart bar.

- [ ] **Step 4: Stop for review**

Compare to `harbour_morning_product_detail` / `_desktop` exports. List any remaining visual gaps in the reply. Do not start cart/checkout restyle.

---

### Task 3: Review gate (no code unless fixes requested)

**Files:** none unless the reviewer asks for polish

- [ ] **Step 1: Side-by-side checklist**

| Area | Phone | Desktop |
| --- | --- | --- |
| Image 4:5 + sold-out stamp | | |
| Title + altName + summary | | |
| Size chips + /100g | | |
| Inline PIN + locality | | |
| Purchase / notify WhatsApp | | |
| Accordions from DB fields | | |
| Also in the shop (if any) | | |
| Shared shell + cart bar | | |

- [ ] **Step 2: Behaviour smoke**

Add size → cart bar count rises; change size; sold-out size disabled; PIN outside zone still fails without locality claim.

- [ ] **Step 3: Hand back**

Product accepted → next plan is Harbour Morning cart. Do not implement cart in this plan.

---

## Self-review

1. **Spec coverage:** Layout match, catalogue-only data, PIN+locality, English-only, no DB, notes for omissions, 390/1280 check — covered in Tasks 1–3.
2. **Placeholders:** None intentional; related section is optional but fully specified.
3. **Types:** `altName` already on `ProductCard` / `ProductDetail` from Home work; related uses `ProductCard[]`.

## Execution handoff

Plan saved to `docs/superpowers/plans/2026-12-16-harbour-morning-product.md`.

**Two execution options:**

1. **Subagent-Driven (recommended)** — fresh subagent per task, review between tasks  
2. **Inline Execution** — run tasks in this session with checkpoints  

Which approach?
