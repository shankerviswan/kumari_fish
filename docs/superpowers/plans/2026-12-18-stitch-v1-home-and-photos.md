# Stitch v1 — Real Photos & Home Refinement Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace placeholder SVG artwork with the 14 real JPEG photos from `design/design-reference/v1/` across the storefront, and refine the Header + Home screen to match the `v1/` Stitch phone (`variant_a_harbour_morning`) and desktop (`harbour_morning_home_desktop`) exports.

**Architecture:** Keep all existing catalogue, pricing, inventory, PIN+locality delivery, and checkout rules unchanged. Copy the 14 `v1/` JPEGs into `web/public/catalogue/`, wire them into `seedCatalogue.ts`, the local `kumari` DB rows, and storefront image fallbacks. Refine `StoreShell` (consolidated sticky header with top-right Basket pill showing item count + rupee subtotal) and `HomeView` (real hero shop photo + 3 real process step photos in the "How we prepare & pack" cards).

**Tech Stack:** Next.js App Router, React 19, Tailwind v4 (Harbour Morning tokens), PostgreSQL 16 (`kumari` / `kumari_test`).

## Global Constraints

- Do not copy prototype HTML, Tailwind CDN, inline scripts, or remote Stitch URLs (`lh3.googleusercontent.com`). All images load locally from `/catalogue/*.jpg`.
- Keep English-only launch, local named-zone PIN+locality confirmation, and server-authoritative totals.
- Do not change the database schema (only update seeded `image_path` data for the existing products/combos).
- Do not commit unless the user asks.

## File Map

| File | Role |
| --- | --- |
| `web/public/catalogue/*.jpg` | 14 local JPEG photos copied from `design/design-reference/v1/*/screen.jpeg` |
| `web/src/server/seedCatalogue.ts` | Point seeded products/combos to `/catalogue/*.jpg` |
| `web/src/components/store/product-view.tsx` | Update `.svg` fallback to `/catalogue/nethili-karuvadu.jpg` |
| `web/src/components/store/cart-view.tsx` | Update `.svg` fallback to `/catalogue/nethili-karuvadu.jpg` |
| `web/src/components/store/store-shell.tsx` | Match `v1/` top-right Basket pill (basket icon + count badge + live rupee total) and consolidated header |
| `web/src/components/store/home-view.tsx` | Wire `/catalogue/hero-shop.jpg` in hero, 3 `/catalogue/process-*.jpg` photos in "How we prepare & pack", and `.jpg` fallbacks |
| `design/harbour-morning-notes.md` | Note `v1/` Home + real JPEG photos update |

---

### Task 1: Wire 14 real JPEG photos into catalogue, seed, and fallbacks

**Files:**
- Assets (already copied): `web/public/catalogue/*.jpg` (14 files)
- Modify: `web/src/server/seedCatalogue.ts`
- Modify: `web/src/components/store/product-view.tsx`
- Modify: `web/src/components/store/cart-view.tsx`

- [ ] **Step 1: Update `web/src/server/seedCatalogue.ts`**
  - `nethili-karuvadu` → `/catalogue/nethili-karuvadu.jpg`
  - `vanjaram-oorugai` → `/catalogue/vanjaram-oorugai.jpg`
  - `coastal-box` → `/catalogue/harbour-starter-pack.jpg`
  - `empty-net` → `/catalogue/sunday-sadhya-combo.jpg`
- [ ] **Step 2: Update local `kumari` DB `image_path` rows** for those 4 seeded slugs so the live storefront immediately renders the real photos.
- [ ] **Step 3: Update fallback image paths** in `product-view.tsx` and `cart-view.tsx` from `/catalogue/nethili.svg` to `/catalogue/nethili-karuvadu.jpg`.
- [ ] **Step 4: Run `npm run typecheck` and `npm test`** (outside sandbox against `kumari_test`).

---

### Task 2: Refine Header & Home to match Stitch `v1/` exports

**Files:**
- Modify: `web/src/components/store/store-shell.tsx`
- Modify: `web/src/components/store/home-view.tsx`
- Modify: `design/harbour-morning-notes.md`

- [ ] **Step 1: Update `StoreShell` header (`web/src/components/store/store-shell.tsx`)**
  - Match `v1/` top-right Basket pill: rounded-pill cream button (`bg-card border border-border hover:border-ink`) with basket icon, count badge (`bg-ink text-card`), and live rupee subtotal (`formatRupees(subtotal)`).
  - Keep the PIN check accessible right in the header/strip without breaking local PIN+locality confirmation.
- [ ] **Step 2: Update `HomeView` (`web/src/components/store/home-view.tsx`)**
  - Hero image: `/catalogue/hero-shop.jpg` (replacing `/catalogue/coast.svg`).
  - "How we prepare & pack" cards: add the 3 real process photos (`/catalogue/process-coast-catch.jpg`, `/catalogue/process-raised-rack.jpg`, `/catalogue/process-vacuum-seal.jpg`) with `aspect-[16/10]` rounded frames above each step's text.
  - Fallback images: `/catalogue/nethili-karuvadu.jpg` and `/catalogue/harbour-starter-pack.jpg`.
- [ ] **Step 3: Update `design/harbour-morning-notes.md`** to record the `v1/` Home + real JPEG photos pass.
- [ ] **Step 4: Run `npm run typecheck` and `npm test`** (outside sandbox).

---

### Task 3: Review gate (human)

- [ ] Compare `/en` at ~390px and ~1280px against `design/design-reference/v1/variant_a_harbour_morning/code.html` and `design/design-reference/v1/harbour_morning_home_desktop/code.html`, then decide whether to commit and move to Product `v1/` + Cart `v1/`.
