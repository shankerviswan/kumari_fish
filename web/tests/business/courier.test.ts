import "./testEnv";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { checkout } from "../../src/server/checkout";
import { closePool, getPool } from "../../src/server/db";
import { DomainError } from "../../src/server/errors";
import { listOpsOrders } from "../../src/server/ops";
import { updateOrderTracking } from "../../src/server/opsOrders";
import { readOrderByToken } from "../../src/server/orderLink";
import { resetAndSeed } from "./seed";

after(async () => {
  await closePool();
});

test("courier checkout succeeds for non-local Indian PIN without slot, applies fee threshold, and stores city/state", async () => {
  const ids = await resetAndSeed();
  await getPool().query("UPDATE settings SET online_payments_enabled = true WHERE id = 1");

  // Below ₹1,200 free-shipping threshold (1 x ₹320 = ₹320) -> ₹99 courier fee
  const belowThreshold = await checkout({
    deliveryMode: "courier",
    channel: "online",
    pin: "600001",
    city: "Chennai",
    state: "Tamil Nadu",
    customerName: "Karthik",
    phone: "9840012345",
    streetAddress: "22 Mount Road",
    lines: [{ kind: "variant", variantId: ids.nethili500, quantity: 1 }],
  });

  assert.equal(belowThreshold.status, "PendingPayment");
  assert.equal(belowThreshold.itemsPaise, 32000);
  assert.equal(belowThreshold.deliveryPaise, 9900);
  assert.equal(belowThreshold.totalPaise, 41900);

  const stored = await getPool().query<{
    delivery_mode: string;
    delivery_pin: string | null;
    delivery_locality: string | null;
    delivery_city: string | null;
    delivery_state: string | null;
    slot_id: number | null;
    zone_id: number | null;
  }>(
    `SELECT delivery_mode, delivery_pin, delivery_locality, delivery_city, delivery_state, slot_id, zone_id
     FROM orders WHERE id = $1`,
    [belowThreshold.orderId],
  );
  assert.equal(stored.rows[0]?.delivery_mode, "courier");
  assert.equal(stored.rows[0]?.delivery_pin, "600001");
  assert.equal(stored.rows[0]?.delivery_locality, null);
  assert.equal(stored.rows[0]?.delivery_city, "Chennai");
  assert.equal(stored.rows[0]?.delivery_state, "Tamil Nadu");
  assert.equal(stored.rows[0]?.slot_id, null);
  assert.equal(stored.rows[0]?.zone_id, null);

  // At/above ₹1,200 free-shipping threshold (4 x ₹320 = ₹1,280) -> ₹0 courier fee
  const aboveThreshold = await checkout({
    deliveryMode: "courier",
    channel: "online",
    pin: "560001",
    city: "Bengaluru",
    state: "Karnataka",
    customerName: "Meena",
    phone: "9840099999",
    streetAddress: "8 MG Road",
    lines: [{ kind: "variant", variantId: ids.nethili500, quantity: 4 }],
  });

  assert.equal(aboveThreshold.itemsPaise, 128000);
  assert.equal(aboveThreshold.deliveryPaise, 0);
  assert.equal(aboveThreshold.totalPaise, 128000);
});

test("courier checkout rejects COD and missing city/state", async () => {
  const ids = await resetAndSeed();
  await getPool().query("UPDATE settings SET online_payments_enabled = true WHERE id = 1");

  await assert.rejects(
    () =>
      checkout({
        deliveryMode: "courier",
        channel: "cod",
        pin: "600001",
        city: "Chennai",
        state: "Tamil Nadu",
        customerName: "Karthik",
        phone: "9840012345",
        streetAddress: "22 Mount Road",
        lines: [{ kind: "variant", variantId: ids.nethili250, quantity: 1 }],
      }),
    (error: unknown) => error instanceof DomainError && error.code === "PAYMENT",
  );

  await assert.rejects(
    () =>
      checkout({
        deliveryMode: "courier",
        channel: "online",
        pin: "600001",
        city: "   ",
        state: "Tamil Nadu",
        customerName: "Karthik",
        phone: "9840012345",
        streetAddress: "22 Mount Road",
        lines: [{ kind: "variant", variantId: ids.nethili250, quantity: 1 }],
      }),
    (error: unknown) => error instanceof DomainError && error.code === "ADDRESS",
  );

  await assert.rejects(
    () =>
      checkout({
        deliveryMode: "courier",
        channel: "online",
        pin: "600001",
        city: "Chennai",
        state: "",
        customerName: "Karthik",
        phone: "9840012345",
        streetAddress: "22 Mount Road",
        lines: [{ kind: "variant", variantId: ids.nethili250, quantity: 1 }],
      }),
    (error: unknown) => error instanceof DomainError && error.code === "ADDRESS",
  );
});

test("updateOrderTracking saves tracking partner and number and readOrderByToken returns them", async () => {
  const ids = await resetAndSeed();
  await getPool().query("UPDATE settings SET online_payments_enabled = true WHERE id = 1");

  const created = await checkout({
    deliveryMode: "courier",
    channel: "online",
    pin: "600001",
    city: "Chennai",
    state: "Tamil Nadu",
    customerName: "Karthik",
    phone: "9840012345",
    streetAddress: "22 Mount Road",
    lines: [{ kind: "variant", variantId: ids.nethili250, quantity: 1 }],
  });

  const saved = await updateOrderTracking({
    orderId: created.orderId,
    actor: "staff@kumarifish.local",
    trackingPartner: "  DTDC  ",
    trackingNumber: "  D12345678  ",
  });

  assert.equal(saved.orderId, created.orderId);
  assert.equal(saved.trackingPartner, "DTDC");
  assert.equal(saved.trackingNumber, "D12345678");

  const orderStatus = await readOrderByToken(created.token);
  assert.equal(orderStatus.deliveryMode, "courier");
  assert.equal(orderStatus.deliveryCity, "Chennai");
  assert.equal(orderStatus.deliveryState, "Tamil Nadu");
  assert.equal(orderStatus.trackingPartner, "DTDC");
  assert.equal(orderStatus.trackingNumber, "D12345678");

  const opsOrders = await listOpsOrders();
  const opsOrder = opsOrders.find((o) => o.id === created.orderId);
  assert.ok(opsOrder);
  assert.equal(opsOrder.deliveryMode, "courier");
  assert.equal(opsOrder.deliveryCity, "Chennai");
  assert.equal(opsOrder.deliveryState, "Tamil Nadu");
  assert.equal(opsOrder.trackingPartner, "DTDC");
  assert.equal(opsOrder.trackingNumber, "D12345678");

  const audit = await getPool().query<{ action: string }>(
    `SELECT action FROM audit_log WHERE entity = 'order' AND entity_id = $1 AND action = 'tracking_updated'`,
    [String(created.orderId)],
  );
  assert.equal(audit.rowCount, 1);
});
