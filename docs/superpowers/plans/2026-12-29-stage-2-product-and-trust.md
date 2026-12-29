# Stage 2 Product Details and Trust Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Help a customer decide on the product page with staff-entered fish facts, price per kg, delivery charge near the price, and a phone Add to cart bar, then show a Home trust block that uses only saved shop facts.

**Architecture:** Add four optional English catalogue fields and hide any blank field. Keep checkout, stock, payment, and order behaviour unchanged. Derive price per kg from the pack-size label, including `1kg`. Show courier charge and free-above from settings next to the product price. On a phone, keep Add to cart reachable with a sticky bar. Home trust reads address, phone, hours, and FSSAI from settings and does not repeat unconfirmed process claims.

**Tech Stack:** Next.js App Router, existing `ProductView`, `/ops/products`, catalogue queries, Node test runner, PostgreSQL.

## Global Constraints

- Start this work after launch-safety PR #9 is merged, on a new branch from `main`. Do not mix it into `feature/launch-safety`.
- Change one screen at a time. Finish the product page before Home trust.
- Catalogue, pricing, inventory, delivery, payment, and order behaviour stay unchanged. Checkout and the server remain the authority for payable totals.
- Shop name, address, phone, hours, FSSAI, delivery charge, and the free-delivery amount come from settings or zone data.
- Launch pages stay in English. Do not add the language switch back.
- Fish facts are staff-entered. Do not invent bones, texture, soak, dish, drying, vacuum, or shelf-life claims.
- Hide a fish-fact field when it is blank. Do not show an empty tile or accordion.
- A ₹0 free-delivery threshold still means delivery is free. Reuse `courierFeeIsFree` from `web/src/lib/deliveryAmount.ts`.
- Use existing catalogue images. Do not copy prototype HTML, Tailwind CDN, inline scripts, or remote Stitch photos.
- This is not a visual restyle of the whole product page. Keep the current Harbour Morning product layout and add the missing facts and purchase help.
- Do not add SEO titles, a sitemap, reviews, YouTube, dish filters, Telegram, coupons, or request limits.
- Do not commit unless the user asks.
- Do not push unless the user asks.
- Test command, from `web/`: `DATABASE_URL='postgresql://poc@/kumari_test?host=/opt/projects/kumari_fish/poc/.pgsock&port=5433' node --import tsx --test --test-concurrency=1 --test-force-exit tests/business/*.test.ts`
- Apply app migrations with `DATABASE_URL` loaded from `web/.env`. A leftover shell `DATABASE_URL` can point at the test database. Use: `node --import tsx --import dotenv/config src/server/migrate.ts`
- Typecheck, from `web/`: `npm run typecheck`
- Check the product page and Home at about 390px and 1280px, then stop for review.

## File map

| File | Role |
| --- | --- |
| `web/db/migrations/007_product_fish_details.sql` | Add optional `bones`, `texture`, `soak`, and `best_dishes` on `product_translations` |
| `web/src/server/catalogue.ts` | Return the new fields on `ProductDetail` |
| `web/src/server/opsProducts.ts` | List, create, and update the new English fields |
| `web/src/app/api/ops/products/route.ts` | Pass the new fields through create and update |
| `web/src/components/ops/products-ops-view.tsx` | Staff inputs for the four facts |
| `web/src/server/storeText.ts` | English labels for the new facts and price per kg |
| `web/src/lib/packPrice.ts` | Parse grams from `250g` and `1kg`, and compute price per kg |
| `web/src/components/store/product-view.tsx` | Show filled fish facts, price per kg, delivery line, and phone sticky Add to cart |
| `web/src/app/(frontend)/[locale]/products/[slug]/page.tsx` | Pass the first zone charge and free-above into the product page |
| `web/src/components/store/store-shell.tsx` | Hide the shell cart bar on the product page so it does not cover the sticky Add bar |
| `web/src/components/store/home-view.tsx` | Trust block from saved shop settings only |
| `web/tests/business/stage2.test.ts` | Field save/hide data, pack-size parsing, and delivery line helper |
| `design/harbour-morning-notes.md` | Record the product-page additions and the Home trust limit |

## Out of this step

- SEO product titles and sitemap
- Reviews, ratings, YouTube, dish filters
- Combo creation in `/ops`
- Policies-page rewrite
- Removing unconfirmed claims already listed in `design/client-questions.md`
- Invented sample values for the new fish fields

---

### Task 1: Staff-entered fish facts

**Files:**
- Create: `web/db/migrations/007_product_fish_details.sql`
- Create: `web/tests/business/stage2.test.ts`
- Modify: `web/src/server/catalogue.ts`
- Modify: `web/src/server/opsProducts.ts`
- Modify: `web/src/app/api/ops/products/route.ts`
- Modify: `web/src/components/ops/products-ops-view.tsx`
- Modify: `web/src/server/storeText.ts`
- Modify: `web/src/components/store/product-view.tsx`

**Interfaces:**
- Consumes: existing `getProduct`, `createProductWithVariants`, `updateProductDetails`, and `cleanOptionalText`
- Produces: `ProductDetail.bones`, `ProductDetail.texture`, `ProductDetail.soak`, `ProductDetail.bestDishes`, each `string | null`

The product page already shows shelf life, salt, packing, ingredients, and how to prepare, and it already hides a blank field. Bones, texture, soak, and best dishes are not stored.

- [ ] **Step 1: Write the failing test**

Create `web/tests/business/stage2.test.ts`:

```typescript
import "./testEnv";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { getProduct } from "../../src/server/catalogue";
import { closePool, getPool } from "../../src/server/db";
import { updateProductDetails } from "../../src/server/opsProducts";
import { resetAndSeed } from "./seed";

after(async () => {
  await closePool();
});

test("staff can save fish facts and a blank fact stays hidden", async () => {
  const ids = await resetAndSeed();
  const before = await getProduct("nethili-karuvadu", "en");
  assert.equal(before?.bones, null);
  assert.equal(before?.texture, null);
  assert.equal(before?.soak, null);
  assert.equal(before?.bestDishes, null);

  await updateProductDetails({
    productId: ids.nethili,
    categorySlug: "karuvadu",
    imagePath: "/catalogue/nethili-karuvadu.jpg",
    nameEn: "Nethili Karuvadu",
    bonesEn: "Small bones remain",
    textureEn: "Firm when fried",
    soakEn: "",
    bestDishesEn: "Fry with onion and chilli",
    actor: "owner",
  });

  const saved = await getProduct("nethili-karuvadu", "en");
  assert.equal(saved?.bones, "Small bones remain");
  assert.equal(saved?.texture, "Firm when fried");
  assert.equal(saved?.soak, null);
  assert.equal(saved?.bestDishes, "Fry with onion and chilli");

  const row = await getPool().query<{ soak: string | null }>(
    "SELECT soak FROM product_translations WHERE product_id = $1 AND locale = 'en'",
    [ids.nethili],
  );
  assert.equal(row.rows[0]?.soak, null);
});
```

If the seed product has no `karuvadu` category or that image path, read the current seed and ops product row and use those values. Do not invent a second product shape.

- [ ] **Step 2: Run the test and confirm it fails**

From `web/`:

```bash
DATABASE_URL='postgresql://poc@/kumari_test?host=/opt/projects/kumari_fish/poc/.pgsock&port=5433' node --import tsx --test --test-concurrency=1 --test-force-exit tests/business/stage2.test.ts
```

Expected: FAIL because `bones` is not on the product, or the migration has not been applied.

- [ ] **Step 3: Add the migration and wire the fields**

Create `web/db/migrations/007_product_fish_details.sql`:

```sql
ALTER TABLE product_translations ADD COLUMN IF NOT EXISTS bones text;
ALTER TABLE product_translations ADD COLUMN IF NOT EXISTS texture text;
ALTER TABLE product_translations ADD COLUMN IF NOT EXISTS soak text;
ALTER TABLE product_translations ADD COLUMN IF NOT EXISTS best_dishes text;
```

Apply it to `kumari_test` before the next test run, and to local `kumari` only when checking the page. Do not run `seed:catalogue` against Railway.

In `catalogue.ts`, add the four fields to `ProductDetail` and select them in `getProduct` with the same English fallback used for ingredients:

```sql
COALESCE(loc.bones, en.bones) AS bones,
COALESCE(loc.texture, en.texture) AS texture,
COALESCE(loc.soak, en.soak) AS soak,
COALESCE(loc.best_dishes, en.best_dishes) AS best_dishes
```

In `opsProducts.ts`, add `bonesEn`, `textureEn`, `soakEn`, and `bestDishesEn` to `OpsProduct`, `listOpsProducts`, `createProductWithVariants`, and `updateProductDetails`. Save blank input as `null` through `cleanOptionalText`.

In `route.ts`, pass those four strings on `createProduct` and `updateProduct`.

In `products-ops-view.tsx`, add four optional English inputs on both the edit form and the create form: Bones, Texture, Soak, Best dishes. Leave the placeholders as staff prompts, such as `e.g. Small bones remain`. Do not prefill sample claims.

In `storeText.ts`, add:

```typescript
"product.bones": "Bones",
"product.texture": "Texture",
"product.soak": "Soak",
"product.bestDishes": "Best dishes",
"product.perKg": "/ kg",
```

In `product-view.tsx`, add a filled fact to the existing attribute grid or accordion list, matching the current shelf-life and ingredients pattern. Omit any fact that is null or blank.

- [ ] **Step 4: Run the focused test, business tests, and typecheck**

Apply the test migration, then from `web/`:

```bash
DATABASE_URL='postgresql://poc@/kumari_test?host=/opt/projects/kumari_fish/poc/.pgsock&port=5433' node --import tsx --test --test-concurrency=1 --test-force-exit tests/business/stage2.test.ts
DATABASE_URL='postgresql://poc@/kumari_test?host=/opt/projects/kumari_fish/poc/.pgsock&port=5433' node --import tsx --test --test-concurrency=1 --test-force-exit tests/business/*.test.ts
npm run typecheck
```

Expected: the new test passes, existing business tests pass, typecheck exits 0.

- [ ] **Step 5: Do not commit**

Leave the work uncommitted for review.

---

### Task 2: Price per kg, including 1kg

**Files:**
- Create: `web/src/lib/packPrice.ts`
- Modify: `web/src/components/store/product-view.tsx`
- Modify: `web/tests/business/stage2.test.ts`

**Interfaces:**
- Consumes: `VariantCard.sizeLabel` and `pricePaise`
- Produces:
  - `gramsFromLabel(label: string): number | null`
  - `pricePerKgPaise(pricePaise: number, sizeLabel: string): number | null`

The product page currently parses only labels that contain `g`, so `1kg` shows no unit price:

```12:15:web/src/components/store/product-view.tsx
function gramsFromLabel(label: string): number | null {
  const match = label.match(/(\d+)\s*g/i)
  return match ? Number(match[1]) : null
}
```

It also shows price per 100g. Stage 2 asks for price per kg, including 1kg.

- [ ] **Step 1: Write the failing tests**

Append to `web/tests/business/stage2.test.ts`:

```typescript
import { gramsFromLabel, pricePerKgPaise } from "../../src/lib/packPrice";

test("pack size labels in grams and kilograms both give a weight", () => {
  assert.equal(gramsFromLabel("250g"), 250);
  assert.equal(gramsFromLabel("500 g"), 500);
  assert.equal(gramsFromLabel("1kg"), 1000);
  assert.equal(gramsFromLabel("1 kg"), 1000);
  assert.equal(gramsFromLabel("jar"), null);
});

test("price per kg uses the pack weight", () => {
  assert.equal(pricePerKgPaise(18000, "250g"), 72000);
  assert.equal(pricePerKgPaise(32000, "1kg"), 32000);
  assert.equal(pricePerKgPaise(22000, "jar"), null);
});
```

- [ ] **Step 2: Run the tests and confirm they fail**

Same focused command as Task 1. Expected: FAIL because `web/src/lib/packPrice.ts` does not exist.

- [ ] **Step 3: Write the helper and show price per kg**

Create `web/src/lib/packPrice.ts`:

```typescript
export function gramsFromLabel(label: string): number | null {
  const kg = label.match(/(\d+(?:\.\d+)?)\s*kg\b/i)
  if (kg) return Math.round(Number(kg[1]) * 1000)
  const grams = label.match(/(\d+(?:\.\d+)?)\s*g\b/i)
  return grams ? Number(grams[1]) : null
}

export function pricePerKgPaise(pricePaise: number, sizeLabel: string): number | null {
  const grams = gramsFromLabel(sizeLabel)
  if (!grams || grams <= 0) return null
  return Math.round((pricePaise * 1000) / grams)
}
```

In `product-view.tsx`, remove the local `gramsFromLabel`. When `pricePerKgPaise` returns a number, show `{formatRupees(pricePerKgPaise(...))} / kg` beside Pack size. If the label has no weight, show no unit price.

- [ ] **Step 4: Run the focused tests, business tests, and typecheck**

Expected: all pass.

- [ ] **Step 5: Do not commit**

---

### Task 3: Delivery charge near the product price

**Files:**
- Modify: `web/src/app/(frontend)/[locale]/products/[slug]/page.tsx`
- Modify: `web/src/components/store/product-view.tsx`
- Modify: `web/tests/business/stage2.test.ts`

**Interfaces:**
- Consumes: `StoreCopy.courierEnabled`, `courierChargePaise`, `courierFreeAbovePaise`, and the first zone `chargePaise` / `freeAbovePaise`
- Produces: `productDeliveryCopy(...)` in `web/src/lib/deliveryAmount.ts`

The product page has a PIN check, but the selected pack price does not show the courier charge or free-above amount.

- [ ] **Step 1: Write the failing test**

Append:

```typescript
import { productDeliveryCopy } from "../../src/lib/deliveryAmount";

test("product delivery copy uses settings and treats a ₹0 threshold as free", () => {
  assert.equal(
    productDeliveryCopy({
      courierEnabled: true,
      courierChargePaise: 9900,
      courierFreeAbovePaise: 120000,
      localChargePaise: 3000,
      localFreeAbovePaise: 50000,
    }),
    "Courier ₹99 · Free above ₹1,200. Local delivery ₹30 · Free above ₹500.",
  );
  assert.equal(
    productDeliveryCopy({
      courierEnabled: true,
      courierChargePaise: 9900,
      courierFreeAbovePaise: 0,
      localChargePaise: 3000,
      localFreeAbovePaise: 0,
    }),
    "Courier Free. Local delivery Free.",
  );
});
```

Use the same rupee formatting as `formatRupees`. If that helper prints `₹99` with no decimals, keep the expected strings exact.

- [ ] **Step 2: Run the test and confirm it fails**

Expected: FAIL because `productDeliveryCopy` does not exist.

- [ ] **Step 3: Add the helper and show it under the pack price**

Add `productDeliveryCopy` to `web/src/lib/deliveryAmount.ts`. Build the sentence only from the numbers passed in. If courier is off, omit the courier part. If there is no local zone, omit the local part.

In the product page, load the first zone the same way the cart page does:

```typescript
const zone = await getPool().query<{ charge_paise: number; free_above_paise: number }>(
  "SELECT charge_paise, free_above_paise FROM zones ORDER BY id LIMIT 1",
)
```

Pass those values into `ProductView`. Under the pack price, show the delivery sentence. Keep the existing PIN check. Do not calculate a payable total on this page.

- [ ] **Step 4: Run the focused tests, business tests, and typecheck**

Expected: all pass.

- [ ] **Step 5: Do not commit**

---

### Task 4: Sticky phone Add to cart

**Files:**
- Modify: `web/src/components/store/product-view.tsx`
- Modify: `web/src/components/store/store-shell.tsx`
- Modify: `design/harbour-morning-notes.md`

**Interfaces:**
- Consumes: the selected variant, cart quantity, sold-out state, and existing Add to cart / stepper behaviour
- Produces: a phone-only sticky purchase bar on the product page

The product image is sticky on desktop. On a phone, Add to cart scrolls away. The shared shell cart bar still appears on the product page.

- [ ] **Step 1: Add the phone bar**

In `product-view.tsx`, add a bar with `lg:hidden` fixed to the bottom, using the same ink and turmeric treatment as the cart bar. Show the selected size price and either Add to cart, the quantity stepper, or Notify me on WhatsApp when that size is sold out. Keep the existing in-page purchase box for desktop, and also keep it in the page flow on phone so the bar is an extra reach control, not a replacement of the size chips.

Give the page enough bottom padding that the bar does not cover the last accordion.

- [ ] **Step 2: Hide the shell cart bar on the product page**

In `store-shell.tsx`, also hide the shell cart bar when the path is a product page, such as `pathname.startsWith(\`/${locale}/products/\`)`. The header cart control still opens `/cart`.

- [ ] **Step 3: Note the change**

In `design/harbour-morning-notes.md`, record that the product page now has a phone sticky Add to cart bar, and that the shell cart bar is hidden there.

- [ ] **Step 4: Check the product page at about 390px and 1280px**

Confirm size change updates the bar price, Add to cart still uses `variant-${id}`, sold-out still offers WhatsApp notify when a number is saved, and desktop still uses the in-page button. Then stop this task for the later review. Do not commit.

---

### Task 5: Home trust from saved shop facts

**Files:**
- Modify: `web/src/components/store/home-view.tsx`
- Modify: `design/harbour-morning-notes.md`

**Interfaces:**
- Consumes: `StoreCopy.address`, `phoneDisplay`, `orderHours`, `fssai`, `brandName`
- Produces: a Home trust block that omits any blank setting

Home already shows packing photos and delivery charges. Several process claims on the shop are still unconfirmed in `design/client-questions.md`. This task must not add new claims such as “Est. 1998”, vacuum sealing, or sand-free drying.

- [ ] **Step 1: Add the trust block**

On Home, after the delivery section, add a short trust block titled with the shop name from settings. Show only the saved facts that are non-blank:

- address
- phone
- order hours
- FSSAI, using the same label rule Home already uses

If every one of those fields is blank, omit the whole block. Do not invent a substitute sentence.

- [ ] **Step 2: Note the limit**

In `design/harbour-morning-notes.md`, record that Home trust uses only saved shop settings, and that unconfirmed process claims stay until the client answers `design/client-questions.md`.

- [ ] **Step 3: Run business tests and typecheck, then check Home at about 390px and 1280px**

Expected: tests pass, typecheck exits 0, blank settings stay hidden. Stop for review. Do not push unless asked.

## Check after all tasks

- Product page shows only filled fish facts.
- `250g` and `1kg` both show a price per kg.
- Product price area shows courier and local delivery charges from settings, including Free when the threshold is ₹0.
- Phone product page keeps Add to cart reachable.
- Home trust shows only saved address, phone, hours, and FSSAI.
- Stop for review. Do not push unless asked.
