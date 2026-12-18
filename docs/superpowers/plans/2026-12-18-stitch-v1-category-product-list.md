# Stitch v1 — Category & Product List (`/en/products`) Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the dedicated Category & Product List page at `/[locale]/products` matching `design/design-reference/v1/harbour_morning_category_product_list/code.html` and `harbour_morning_category_product_list_desktop/code.html`, including the desktop sticky left filter sidebar, sort dropdown, and mobile 2-column grid.

**Architecture:** Server page `web/src/app/(frontend)/[locale]/products/page.tsx` loads the real catalogue via `readCatalogue(locale)` (reusing the exact same server data shape as Home — no new data shape). Client component `web/src/components/store/products-list-view.tsx` renders:
- Desktop (`lg:`): `lg:grid-cols-[260px_1fr]` with a sticky left filter `<aside>` (Search input, Category list buttons, Budget quick filters `Under ₹250` / `Under ₹500` / `Under ₹750`, and Reset) + right product grid (`grid-cols-2 md:grid-cols-3 xl:grid-cols-4`) with item count & Sort select (`Featured`, `Price: Low to High`, `Price: High to Low`).
- Phone (`< lg`): Back to Home link + page heading, stacked Search + scrollable Category chips + Quick filter chips + Sort select, and a 2-column product grid (`grid-cols-2`).
- Each product card uses the real catalogue fields (`imagePath`, `name`, `altName`, `tag`, `variants` with size selector + price + Add / Quantity stepper synced with `useCart()`, and sold-out state).
- Link Home's **"Shop All Items"** CTA and Product Detail's **"Back to products"** breadcrumb to `/[locale]/products`.

**Tech Stack:** Next.js App Router, React 19, Tailwind v4 (Harbour Morning tokens), existing `readCatalogue()` and `useCart()`.

## Global Constraints

- Reuse `ProductCard` data from `readCatalogue(locale)` — do not create a second product data shape.
- Use local `/catalogue/*.jpg` photos and real DB prices/stock.
- English launch only; keep `max-w-7xl` container width matching `StoreShell`.
- Do not commit unless the user asks.

## File Map

| File | Role |
| --- | --- |
| `web/src/app/(frontend)/[locale]/products/page.tsx` | New server page loading `readCatalogue(locale)` and rendering `ProductsListView` |
| `web/src/components/store/products-list-view.tsx` | New client component with desktop sticky left filter sidebar, mobile stacked filters, sort dropdown, and 2–4 col product grid |
| `web/src/components/store/home-view.tsx` | Point **"Shop All Items"** hero CTA to `/${locale}/products` |
| `web/src/components/store/product-view.tsx` | Point back link to `/${locale}/products` (so users return to the product list cleanly) |
| `design/harbour-morning-notes.md` | Record `/[locale]/products` Category & Product List page |

---

### Task 1: Build `/[locale]/products` page, `ProductsListView`, and navigation links

- [ ] **Step 1:** Create `web/src/app/(frontend)/[locale]/products/page.tsx` reading `readCatalogue(locale)` and passing `products`, `copy`, `locale` (plus initial `category` / `q` query params if present) to `ProductsListView`.
- [ ] **Step 2:** Create `web/src/components/store/products-list-view.tsx` matching `v1/` Category & Product List phone & desktop exports (back link, sticky left filter `<aside>` on `lg:`, mobile filter toolbar on `< lg`, sort select, item count, empty state with "Show all items", and product cards with size chips, Add/Quantity stepper, and sold-out treatment).
- [ ] **Step 3:** Update Home hero **"Shop All Items"** link in `home-view.tsx` and Product Detail back link in `product-view.tsx` to `/${locale}/products`.
- [ ] **Step 4:** Update `design/harbour-morning-notes.md` and run `npm run typecheck`.

---

### Task 2: Verification & review gate

- [ ] Verify `npm run typecheck` and `catalogue.test.ts`, then stop for your 390px and 1280px review on `/en/products`.
