import "./testEnv";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { productDeliveryCopy } from "../../src/lib/deliveryAmount";
import { getProduct } from "../../src/server/catalogue";
import { closePool, getPool } from "../../src/server/db";
import {
  createProductWithVariants,
  listOpsProducts,
  updateProductDetails,
} from "../../src/server/opsProducts";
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

test("staff can enter fish facts when creating a product", async () => {
  await resetAndSeed();
  const created = await createProductWithVariants({
    slug: "test-karuvadu",
    categorySlug: "karuvadu",
    imagePath: "/catalogue/nethili-karuvadu.jpg",
    nameEn: "Test Karuvadu",
    bonesEn: "  ",
    textureEn: "Firm when fried",
    soakEn: "Soak before frying",
    bestDishesEn: "Fry with onion and chilli",
    variants: [{ sizeLabel: "250g", pricePaise: 18000, onHand: 5 }],
    actor: "owner",
  });

  const { products } = await listOpsProducts();
  const listed = products.find((product) => product.id === created.productId);
  assert.equal(listed?.bonesEn, null);
  assert.equal(listed?.textureEn, "Firm when fried");
  assert.equal(listed?.soakEn, "Soak before frying");
  assert.equal(listed?.bestDishesEn, "Fry with onion and chilli");
});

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

test("product delivery copy leaves out courier when off and local delivery when there is no zone", () => {
  const settings = {
    courierEnabled: true,
    courierChargePaise: 9900,
    courierFreeAbovePaise: 120000,
    localChargePaise: 3000,
    localFreeAbovePaise: 50000,
  };
  assert.equal(
    productDeliveryCopy({ ...settings, courierEnabled: false }),
    "Local delivery ₹30 · Free above ₹500.",
  );
  assert.equal(
    productDeliveryCopy({ ...settings, localChargePaise: null, localFreeAbovePaise: null }),
    "Courier ₹99 · Free above ₹1,200.",
  );
  assert.equal(
    productDeliveryCopy({
      ...settings,
      courierEnabled: false,
      localChargePaise: null,
      localFreeAbovePaise: null,
    }),
    null,
  );
});
