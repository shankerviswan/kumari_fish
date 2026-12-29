import "./testEnv";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { getProduct, listCatalogue } from "../../src/server/catalogue";
import { checkout } from "../../src/server/checkout";
import { closePool, getPool } from "../../src/server/db";
import { DomainError } from "../../src/server/errors";
import { readOrderByToken } from "../../src/server/orderLink";
import { readOpsOverview } from "../../src/server/ops";
import { listOpsProducts, setProductArchived } from "../../src/server/opsProducts";
import { resetAndSeed, type SampleIds } from "./seed";

after(async () => {
  await closePool();
});

function guestOrder(
  ids: SampleIds,
  overrides: Partial<Parameters<typeof checkout>[0]> = {},
): Parameters<typeof checkout>[0] {
  return {
    channel: "cod",
    slotId: ids.slot,
    pin: "629001",
    locality: "Nagercoil",
    customerName: "Anitha",
    phone: "9876543210",
    streetAddress: "14 Harbour Road",
    lines: [{ kind: "variant", variantId: ids.nethili250, quantity: 1 }],
    ...overrides,
  };
}

test("an archived product leaves the shop and checkout refuses it", async () => {
  const ids = await resetAndSeed();
  await setProductArchived({
    productId: ids.nethili,
    archived: true,
    actor: "owner@kumarifish.local",
  });

  const catalogue = await listCatalogue("en");
  assert.equal(
    catalogue.products.some((product) => product.id === ids.nethili),
    false,
  );
  assert.equal(await getProduct("nethili-karuvadu", "en"), null);

  await assert.rejects(
    () => checkout(guestOrder(ids)),
    (error: unknown) => error instanceof DomainError && error.code === "CART",
  );

  const ops = await listOpsProducts();
  const archived = ops.products.find((product) => product.id === ids.nethili);
  assert.equal(archived?.archived, true);
  assert.equal(ops.products.find((product) => product.id === ids.vanjaram)?.archived, false);
});

test("restore puts an archived product back on sale", async () => {
  const ids = await resetAndSeed();
  await setProductArchived({
    productId: ids.nethili,
    archived: true,
    actor: "owner@kumarifish.local",
  });
  await setProductArchived({
    productId: ids.nethili,
    archived: false,
    actor: "owner@kumarifish.local",
  });

  const product = await getProduct("nethili-karuvadu", "en");
  assert.equal(product?.id, ids.nethili);
  const created = await checkout(guestOrder(ids));
  assert.equal(created.status, "AwaitingConfirmation");
});

test("a combo is unavailable and refused when a component product is archived", async () => {
  const ids = await resetAndSeed();
  await setProductArchived({
    productId: ids.vanjaram,
    archived: true,
    actor: "owner@kumarifish.local",
  });

  const catalogue = await listCatalogue("en");
  assert.equal(catalogue.combos.find((combo) => combo.id === ids.coastalBox)?.available, false);

  await assert.rejects(
    () =>
      checkout(
        guestOrder(ids, {
          lines: [{ kind: "combo", comboId: ids.coastalBox, quantity: 1 }],
        }),
      ),
    (error: unknown) => error instanceof DomainError && error.code === "CART",
  );
});

test("low-stock alerts skip archived products", async () => {
  const ids = await resetAndSeed();
  await getPool().query(
    "UPDATE variants SET on_hand = 2, reserved = 0, committed = 0 WHERE id = $1",
    [ids.nethili250],
  );
  await getPool().query(
    "UPDATE variants SET on_hand = 1, reserved = 0, committed = 0 WHERE id = $1",
    [ids.vanjaram250],
  );

  const before = await readOpsOverview();
  assert.equal(
    before.lowStock.some((item) => item.variantId === ids.nethili250),
    true,
  );

  await setProductArchived({
    productId: ids.nethili,
    archived: true,
    actor: "owner@kumarifish.local",
  });

  const afterArchive = await readOpsOverview();
  assert.equal(
    afterArchive.lowStock.some((item) => item.variantId === ids.nethili250),
    false,
  );
  assert.equal(
    afterArchive.lowStock.some((item) => item.variantId === ids.vanjaram250),
    true,
  );
});

test("archiving a product leaves an existing order readable", async () => {
  const ids = await resetAndSeed();
  const created = await checkout(guestOrder(ids));
  await setProductArchived({
    productId: ids.nethili,
    archived: true,
    actor: "owner@kumarifish.local",
  });

  const order = await readOrderByToken(created.token);
  assert.equal(order.orderId, created.orderId);
  assert.equal(order.lines[0]?.nameEn.includes("Nethili"), true);
});
