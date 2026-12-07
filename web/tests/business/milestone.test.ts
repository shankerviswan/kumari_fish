import assert from "node:assert/strict";
import { after, test } from "node:test";
import { PATCH } from "../../src/app/api/orders/[id]/route.ts";
import { POST as transitionPost } from "../../src/app/api/orders/transitions/route.ts";
import { closePool, getPool, withTx } from "../../src/server/db.ts";
import { DomainError } from "../../src/server/errors.ts";
import { assertSafeResetTarget } from "../../src/server/guard.ts";
import { checkout } from "../../src/server/checkout.ts";
import { applyInventory, writeAudit } from "../../src/server/inventory.ts";
import { productName, screenText } from "../../src/server/i18n.ts";
import { attachGatewayOrder, handleWebhook } from "../../src/server/payments.ts";
import { webhookSignature } from "../../src/server/razorpay.ts";
import { transitionOrder } from "../../src/server/transitions.ts";
import { resetAndSeed } from "./seed.ts";

const secret = "poc-webhook-secret";

after(async () => {
  await closePool();
});

test("reset guard rejects kumari and kumari_poc", () => {
  assert.throws(
    () => assertSafeResetTarget("postgresql://poc@/kumari?host=/tmp/socket&port=5433"),
    /Refusing to reset protected database kumari/,
  );
  assert.throws(
    () => assertSafeResetTarget("postgresql://poc@/kumari_poc?host=/tmp/socket&port=5433"),
    /Refusing to reset protected database kumari_poc/,
  );
  assert.doesNotThrow(() =>
    assertSafeResetTarget("postgresql://poc@/kumari_test?host=/tmp/socket&port=5433"),
  );
});

test("invalid transition writes no status event or audit row", async () => {
  const ids = await resetAndSeed();
  const created = await checkout(guest(ids));
  const before = await counts();
  await assert.rejects(
    () => withTx((client) => transitionOrder(client, {
      orderId: created.orderId,
      to: "Delivered",
      actor: "owner",
      reason: "skip the queue",
    })),
    (error: unknown) => error instanceof DomainError && error.code === "TRANSITION",
  );
  const order = await getPool().query("SELECT status FROM orders WHERE id = $1", [created.orderId]);
  assert.equal(order.rows[0].status, "AwaitingConfirmation");
  assert.deepEqual(await counts(), before);
});

test("failed operation rolls back stock, status, and audit", async () => {
  const ids = await resetAndSeed();
  const created = await checkout(guest(ids, { phone: "9000000002" }));
  const stockBefore = await stock(ids.nethili250);
  const before = await counts();
  await assert.rejects(withTx(async (client) => {
    await applyInventory(client, {
      variantId: ids.nethili250,
      type: "reserve",
      quantity: 1,
      reason: "will roll back",
      actor: "test",
      orderId: created.orderId,
    });
    await writeAudit(client, { entity: "order", entityId: created.orderId, action: "boom", actor: "test" });
    await client.query("UPDATE orders SET status = 'Delivered' WHERE id = $1", [created.orderId]);
    throw new Error("boom");
  }));
  assert.deepEqual(await stock(ids.nethili250), stockBefore);
  assert.deepEqual(await counts(), before);
  const order = await getPool().query("SELECT status FROM orders WHERE id = $1", [created.orderId]);
  assert.equal(order.rows[0].status, "AwaitingConfirmation");
});

test("direct order writes are rejected", async () => {
  const ids = await resetAndSeed();
  const created = await checkout(guest(ids, { phone: "9000000003" }));
  const response = await PATCH();
  assert.equal(response.status, 403);
  const body = await response.json();
  assert.match(body.error, /transition service/);
  const order = await getPool().query("SELECT status FROM orders WHERE id = $1", [created.orderId]);
  assert.equal(order.rows[0].status, "AwaitingConfirmation");
  const routeResponse = await transitionPost(new Request("http://local/api/orders/transitions", {
    method: "POST",
    body: JSON.stringify({ orderId: created.orderId, to: "Delivered", actor: "intruder" }),
  }));
  assert.equal(routeResponse.status, 409);
  const after = await getPool().query("SELECT status FROM orders WHERE id = $1", [created.orderId]);
  assert.equal(after.rows[0].status, "AwaitingConfirmation");
});

test("fake gateway duplicate and late capture", async () => {
  const ids = await resetAndSeed();
  await getPool().query("UPDATE settings SET online_payments_enabled = true WHERE id = 1");
  const created = await checkout(guest(ids, { phone: "9000000004", channel: "online" }));
  await attachGatewayOrder(created.orderId, "order_fake");
  const body = capture("evt_once", "pay_once", "order_fake", created.totalPaise);
  const signature = webhookSignature(body, secret);
  const [first, second] = await Promise.all([
    handleWebhook(body, signature, secret),
    handleWebhook(body, signature, secret),
  ]);
  assert.equal([first, second].filter((result) => result.duplicate).length, 1);
  const confirmed = await getPool().query("SELECT status, payment_status FROM orders WHERE id = $1", [created.orderId]);
  assert.equal(confirmed.rows[0].status, "Confirmed");
  assert.equal(confirmed.rows[0].payment_status, "Paid");
  const reserved = await stock(ids.nethili250);
  assert.equal(reserved.committed, 1);

  const late = await checkout(guest(ids, { phone: "9000000005", channel: "online" }));
  await attachGatewayOrder(late.orderId, "order_late");
  await getPool().query("UPDATE orders SET hold_until = now() - interval '1 minute' WHERE id = $1", [late.orderId]);
  const lateBody = capture("evt_late", "pay_late", "order_late", late.totalPaise);
  const lateResult = await handleWebhook(lateBody, webhookSignature(lateBody, secret), secret);
  assert.equal(lateResult.outcome, "needs_review");
  const reviewed = await getPool().query(
    "SELECT status, payment_status, needs_review FROM orders WHERE id = $1",
    [late.orderId],
  );
  assert.equal(reviewed.rows[0].status, "Cancelled");
  assert.equal(reviewed.rows[0].payment_status, "Paid");
  assert.equal(reviewed.rows[0].needs_review, true);
  const audit = await getPool().query(
    "SELECT count(*)::int AS count FROM audit_log WHERE entity = 'payment' AND action = 'late_capture' AND entity_id = $1",
    [String(late.orderId)],
  );
  assert.equal(Number(audit.rows[0].count), 1);
});

test("COD hold is capped by the slot cutoff and online payment stays off", async () => {
  const ids = await resetAndSeed();
  await getPool().query("UPDATE slots SET cutoff_at = now() + interval '30 minutes' WHERE id = $1", [ids.slot]);
  const created = await checkout(guest(ids, { phone: "9000000006" }));
  const row = await getPool().query<{ hold_until: Date; cutoff_at: Date }>(
    `SELECT o.hold_until, s.cutoff_at FROM orders o JOIN slots s ON s.id = o.slot_id WHERE o.id = $1`,
    [created.orderId],
  );
  assert.equal(row.rows[0].hold_until.getTime(), row.rows[0].cutoff_at.getTime());
  await assert.rejects(
    () => checkout(guest(ids, { phone: "9000000007", channel: "online" })),
    (error: unknown) => error instanceof DomainError && error.code === "PAYMENTS",
  );
});

test("combo and screen text fall back to English", async () => {
  const ids = await resetAndSeed();
  assert.equal(await screenText("checkout.title", "ta"), "செக்அவுட்");
  assert.equal(await productName(ids.vanjaram, "ta"), "Vanjaram Oorugai");
  const combo = await getPool().query(
    `SELECT name FROM combo_translations WHERE combo_id = $1 AND locale = 'ta'`,
    [ids.coastalBox],
  );
  assert.equal(combo.rowCount, 0);
  const bought = await checkout(guest(ids, {
    phone: "9000000008",
    lines: [{ kind: "combo", comboId: ids.coastalBox, quantity: 1 }],
  }));
  const line = await getPool().query("SELECT name_en, name_ta FROM order_lines WHERE order_id = $1", [bought.orderId]);
  assert.equal(line.rows[0].name_en, "Coastal box");
  assert.equal(line.rows[0].name_ta, null);
});

test("slot capacity holds under concurrency", async () => {
  const ids = await resetAndSeed();
  const slot = await getPool().query<{ id: number }>(
    `INSERT INTO slots (name, capacity, cutoff_at) VALUES ('Tight', 3, now() + interval '1 day') RETURNING id`,
  );
  const attempts = await Promise.allSettled(
    Array.from({ length: 20 }, (_, index) => checkout(guest(ids, {
      phone: String(8200000100 + index),
      slotId: slot.rows[0].id,
    }))),
  );
  assert.equal(attempts.filter((result) => result.status === "fulfilled").length, 3);
});

test("last unit race", { timeout: 120_000 }, async () => {
  const ids = await resetAndSeed();
  await getPool().query("UPDATE slots SET capacity = 500 WHERE id = $1", [ids.slot]);
  for (let attempt = 0; attempt < 100; attempt += 1) {
    await getPool().query(
      "UPDATE variants SET on_hand = 1, reserved = 0, committed = 0 WHERE id = $1",
      [ids.nethili250],
    );
    const results = await Promise.allSettled([
      checkout(guest(ids, { phone: String(8000000100 + attempt) })),
      checkout(guest(ids, { phone: String(8100000100 + attempt) })),
    ]);
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    const row = await stock(ids.nethili250);
    assert.equal(row.on_hand, 1);
    assert.equal(row.reserved, 1);
    assert.equal(row.committed, 0);
  }
});

function guest(ids: Awaited<ReturnType<typeof resetAndSeed>>, over: Record<string, unknown> = {}) {
  return {
    lines: [{ kind: "variant" as const, variantId: ids.nethili250, quantity: 1 }],
    phone: "9876543210",
    customerName: "Guest",
    locality: "Nagercoil",
    pin: "629001",
    slotId: ids.slot,
    channel: "cod" as const,
    clientTotalPaise: 1,
    ...over,
  };
}

async function stock(id: number) {
  const result = await getPool().query("SELECT on_hand, reserved, committed FROM variants WHERE id = $1", [id]);
  return result.rows[0] as { on_hand: number; reserved: number; committed: number };
}

async function counts() {
  const events = await getPool().query("SELECT count(*)::int AS count FROM order_status_events");
  const audit = await getPool().query("SELECT count(*)::int AS count FROM audit_log");
  return { events: Number(events.rows[0].count), audit: Number(audit.rows[0].count) };
}

function capture(eventId: string, paymentId: string, gatewayOrderId: string, amount: number) {
  return JSON.stringify({
    id: eventId,
    event: "payment.captured",
    payload: { payment: { entity: { id: paymentId, order_id: gatewayOrderId, amount, currency: "INR", status: "captured" } } },
  });
}
