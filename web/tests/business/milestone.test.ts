import "./testEnv";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { getPayload, type Payload } from "payload";
import config from "../../src/payload.config";
import { POST as checkoutPost } from "../../src/app/api/checkout/route";
import { PATCH } from "../../src/app/api/orders/[id]/route";
import { POST as payPost } from "../../src/app/api/orders/pay/route";
import { POST as transitionPost } from "../../src/app/api/orders/transitions/route";
import { POST as webhookPost } from "../../src/app/api/webhooks/razorpay/route";
import { closePool, getPool, withTx } from "../../src/server/db";
import { DomainError } from "../../src/server/errors";
import { assertSafeResetTarget } from "../../src/server/guard";
import { checkout } from "../../src/server/checkout";
import { applyInventory, writeAudit } from "../../src/server/inventory";
import { releaseExpiredOnlineHolds } from "../../src/server/jobs";
import { countExpiredHolds } from "../../src/server/ops";
import { releaseAllExpiredHolds } from "../../src/server/opsOrders";
import { productName, screenText } from "../../src/server/i18n";
import { readOrderByToken } from "../../src/server/orderLink";
import { attachGatewayOrder, handleWebhook } from "../../src/server/payments";
import { webhookSignature } from "../../src/server/razorpay";
import { transitionOrder } from "../../src/server/transitions";
import { resetAndSeed } from "./seed";

const secret = "poc-webhook-secret";
let payloadApp: Payload | undefined;

after(async () => {
  await closePool();
  if (payloadApp) await payloadApp.destroy();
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
    body: JSON.stringify({ orderId: created.orderId, to: "Confirmed", actor: "intruder" }),
  }));
  assert.equal(routeResponse.status, 401);
  const after = await getPool().query("SELECT status FROM orders WHERE id = $1", [created.orderId]);
  assert.equal(after.rows[0].status, "AwaitingConfirmation");
});

test("fake gateway duplicate and late capture", async () => {
  const ids = await resetAndSeed();
  await getPool().query("UPDATE settings SET online_payments_enabled = true WHERE id = 1");
  const created = await checkout(guest(ids, { phone: "9000000004", channel: "online" }));
  await attachGatewayOrder(created.orderId, "order_fake");
  const body = capture("pay_once", "order_fake", created.totalPaise);
  const signature = webhookSignature(body, secret);
  const [first, second] = await Promise.all([
    handleWebhook(body, signature, "evt_once", secret),
    handleWebhook(body, signature, "evt_once", secret),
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
  const lateBody = capture("pay_late", "order_late", late.totalPaise);
  const lateResult = await handleWebhook(lateBody, webhookSignature(lateBody, secret), "evt_late", secret);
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

test("webhook route reads the event id header and accepts events for other apps", async () => {
  const ids = await resetAndSeed();
  await getPool().query("UPDATE settings SET online_payments_enabled = true WHERE id = 1");
  const created = await checkout(guest(ids, { phone: "9000000018", channel: "online" }));
  await attachGatewayOrder(created.orderId, "order_route");
  process.env.RAZORPAY_WEBHOOK_SECRET = secret;
  const send = (body: string, eventId?: string) => webhookPost(new Request("http://local/api/webhooks/razorpay", {
    method: "POST",
    headers: {
      "x-razorpay-signature": webhookSignature(body, secret),
      ...(eventId ? { "x-razorpay-event-id": eventId } : {}),
    },
    body,
  }));

  const other = await send(capture("pay_other", "order_other_app", 100), "evt_other");
  assert.equal(other.status, 200);
  assert.equal((await other.json()).ignored, "unknown_order");

  const body = capture("pay_route", "order_route", created.totalPaise);
  assert.equal((await send(body)).status, 400);
  assert.equal((await send(body, "evt_route")).status, 200);
  const row = await getPool().query("SELECT status, payment_status FROM orders WHERE id = $1", [created.orderId]);
  assert.equal(row.rows[0].status, "Confirmed");
  assert.equal(row.rows[0].payment_status, "Paid");
});

test("a failed payment that is later captured confirms the order once", async () => {
  const ids = await resetAndSeed();
  await getPool().query("UPDATE settings SET online_payments_enabled = true WHERE id = 1");
  const created = await checkout(guest(ids, { phone: "9000000031", channel: "online" }));
  await attachGatewayOrder(created.orderId, "order_retry");

  const failedBody = paymentEvent("payment.failed", "pay_retry", "order_retry", created.totalPaise);
  const failed = await handleWebhook(failedBody, webhookSignature(failedBody, secret), "evt_retry_failed", secret);
  assert.equal(failed.outcome, "failed");
  assert.equal((await stock(ids.nethili250)).reserved, 1);

  const body = capture("pay_retry", "order_retry", created.totalPaise);
  const signature = webhookSignature(body, secret);
  const captured = await handleWebhook(body, signature, "evt_retry_captured", secret);
  assert.equal(captured.outcome, "confirmed");
  // A second event for the same capture must not move stock again.
  const repeated = await handleWebhook(body, signature, "evt_retry_captured_again", secret);
  assert.equal(repeated.applied, false);

  const order = await getPool().query("SELECT status, payment_status FROM orders WHERE id = $1", [created.orderId]);
  assert.deepEqual(order.rows[0], { status: "Confirmed", payment_status: "Paid" });
  const after = await stock(ids.nethili250);
  assert.equal(after.reserved, 0);
  assert.equal(after.committed, 1);
  assert.deepEqual(await attemptsFor("pay_retry"), [{ status: "paid", amount_paise: created.totalPaise }]);
  const extra = await getPool().query("SELECT id FROM extra_captures WHERE order_id = $1", [created.orderId]);
  assert.equal(extra.rowCount, 0);
});

test("a late failed event never downgrades a paid order", async () => {
  const ids = await resetAndSeed();
  await getPool().query("UPDATE settings SET online_payments_enabled = true WHERE id = 1");
  const created = await checkout(guest(ids, { phone: "9000000032", channel: "online" }));
  await attachGatewayOrder(created.orderId, "order_paid_first");
  const body = capture("pay_paid_first", "order_paid_first", created.totalPaise);
  await handleWebhook(body, webhookSignature(body, secret), "evt_paid_first", secret);

  const failedBody = paymentEvent("payment.failed", "pay_paid_first", "order_paid_first", created.totalPaise);
  const failed = await handleWebhook(failedBody, webhookSignature(failedBody, secret), "evt_failed_second", secret);
  assert.equal(failed.applied, false);

  const order = await getPool().query("SELECT status, payment_status FROM orders WHERE id = $1", [created.orderId]);
  assert.deepEqual(order.rows[0], { status: "Confirmed", payment_status: "Paid" });
  assert.equal((await stock(ids.nethili250)).committed, 1);
  assert.deepEqual(await attemptsFor("pay_paid_first"), [{ status: "paid", amount_paise: created.totalPaise }]);
});

test("a gateway order cannot be replaced once attached", async () => {
  const ids = await resetAndSeed();
  await getPool().query("UPDATE settings SET online_payments_enabled = true WHERE id = 1");
  const created = await checkout(guest(ids, { phone: "9000000033", channel: "online" }));
  await attachGatewayOrder(created.orderId, "order_first");
  await assert.rejects(
    () => attachGatewayOrder(created.orderId, "order_second"),
    (error: unknown) => error instanceof DomainError && error.code === "PAYMENT",
  );
  const row = await getPool().query("SELECT gateway_order_id FROM orders WHERE id = $1", [created.orderId]);
  assert.equal(row.rows[0].gateway_order_id, "order_first");
});

test("pay now reopens the existing gateway order only while it can be paid", async () => {
  const ids = await resetAndSeed();
  await getPool().query("UPDATE settings SET online_payments_enabled = true WHERE id = 1");
  const created = await checkout(guest(ids, { phone: "9000000034", channel: "online" }));

  await withGateway(async () => {
    throw new Error("Pay now must not call Razorpay.");
  }, async () => {
    const notAttached = await payNow({ token: created.token });
    assert.equal(notAttached.status, 400);

    await attachGatewayOrder(created.orderId, "order_pay_now");
    const open = await readOrderByToken(created.token);
    assert.equal(open.paymentWindow, "open");
    assert.ok(open.holdUntil);

    // An order id or amount sent by the browser is ignored.
    const payable = await payNow({ token: created.token, orderId: "order_other", amountPaise: 1 });
    assert.equal(payable.status, 200);
    assert.deepEqual(await payable.json(), {
      keyId: "rzp_test_stub",
      orderId: "order_pay_now",
      amountPaise: created.totalPaise,
      name: "Guest",
      phone: "9000000034",
    });

    assert.equal((await payNow({ token: "not-a-token" })).status, 400);
    assert.equal((await payNow({})).status, 400);

    await getPool().query("UPDATE orders SET hold_until = now() - interval '1 minute' WHERE id = $1", [created.orderId]);
    const ended = await payNow({ token: created.token });
    assert.equal(ended.status, 400);
    assert.match((await ended.json()).message, /payment time .* has ended/);
    assert.equal((await readOrderByToken(created.token)).paymentWindow, "ended");
    await getPool().query("UPDATE orders SET hold_until = now() + interval '5 minutes' WHERE id = $1", [created.orderId]);

    await getPool().query("UPDATE order_tokens SET expires_at = now() - interval '1 minute' WHERE order_id = $1", [created.orderId]);
    const expiredLink = await payNow({ token: created.token });
    assert.equal(expiredLink.status, 400);
    assert.match((await expiredLink.json()).message, /link has expired/);
    await getPool().query("UPDATE order_tokens SET expires_at = now() + interval '1 day' WHERE order_id = $1", [created.orderId]);

    const body = capture("pay_pay_now", "order_pay_now", created.totalPaise);
    await handleWebhook(body, webhookSignature(body, secret), "evt_pay_now", secret);
    const paid = await payNow({ token: created.token });
    assert.equal(paid.status, 400);
    assert.match((await paid.json()).message, /already paid/);
    assert.equal((await readOrderByToken(created.token)).paymentWindow, null);

    const cod = await checkout(guest(ids, { phone: "9000000035" }));
    assert.equal((await payNow({ token: cod.token })).status, 400);
  });
});

test("a gateway order that cannot start cancels the order and releases stock", async () => {
  const ids = await resetAndSeed();
  await getPool().query("UPDATE settings SET online_payments_enabled = true WHERE id = 1");
  const before = await stock(ids.nethili250);
  const failures: (typeof fetch)[] = [
    async () => new Response("gateway internals", { status: 500 }),
    async () => { throw new TypeError("fetch failed: connect ECONNREFUSED"); },
    async () => Response.json({ unexpected: true }),
  ];

  for (const failure of failures) {
    const response = await withGateway(failure, () => placeOnlineOrder(ids));
    assert.equal(response.status, 400);
    const body = await response.json();
    assert.equal(body.message, "Payment could not be started. You have not been charged. Please try again.");
    assert.equal(body.token, undefined);

    const order = await getPool().query<{ id: number; status: string; payment_status: string }>(
      "SELECT id, status, payment_status FROM orders ORDER BY id DESC LIMIT 1",
    );
    assert.equal(order.rows[0].status, "Cancelled");
    assert.equal(order.rows[0].payment_status, "Failed");
    assert.deepEqual(await stock(ids.nethili250), before);
    const history = await getPool().query(
      "SELECT from_status, to_status FROM order_status_events WHERE order_id = $1 ORDER BY id DESC LIMIT 1",
      [order.rows[0].id],
    );
    assert.deepEqual(history.rows[0], { from_status: "PendingPayment", to_status: "Cancelled" });
  }
  const orders = await getPool().query("SELECT count(*)::int AS count FROM orders");
  assert.equal(Number(orders.rows[0].count), failures.length);
});

test("a gateway order that cannot be attached cancels the order and releases stock", async () => {
  const ids = await resetAndSeed();
  await getPool().query("UPDATE settings SET online_payments_enabled = true WHERE id = 1");
  const before = await stock(ids.nethili250);
  let reservedDuringCall = 0;

  const response = await withGateway(async (_url, init) => {
    reservedDuringCall = (await stock(ids.nethili250)).reserved;
    // Another gateway order gets there first, so Razorpay succeeds but the attach is refused.
    await getPool().query(
      "UPDATE orders SET gateway_order_id = 'order_already_attached' WHERE id = (SELECT max(id) FROM orders)",
    );
    return Response.json({ id: "order_too_late", amount: JSON.parse(String(init?.body)).amount });
  }, () => placeOnlineOrder(ids));

  assert.equal(reservedDuringCall, before.reserved + 1);
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(body.message, "Payment could not be started. You have not been charged. Please try again.");
  assert.equal(body.razorpay, undefined);
  const order = await getPool().query("SELECT status, payment_status, gateway_order_id FROM orders");
  assert.deepEqual(order.rows, [
    { status: "Cancelled", payment_status: "Failed", gateway_order_id: "order_already_attached" },
  ]);
  assert.deepEqual(await stock(ids.nethili250), before);
});

test("an online checkout attaches the gateway order it returns", async () => {
  const ids = await resetAndSeed();
  await getPool().query("UPDATE settings SET online_payments_enabled = true WHERE id = 1");
  const response = await withGateway(
    async (_url, init) => Response.json({ id: "order_started", amount: JSON.parse(String(init?.body)).amount }),
    () => placeOnlineOrder(ids),
  );
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.deepEqual(body.razorpay, { keyId: "rzp_test_stub", orderId: "order_started", amountPaise: body.totalPaise });
  const row = await getPool().query("SELECT status, gateway_order_id FROM orders WHERE id = $1", [body.orderId]);
  assert.deepEqual(row.rows[0], { status: "PendingPayment", gateway_order_id: "order_started" });
});

test("staff confirm every COD order, even after an earlier delivery", async () => {
  const ids = await resetAndSeed();
  const first = await checkout(guest(ids, { phone: "9000000036" }));
  await getPool().query("UPDATE orders SET status = 'Delivered' WHERE id = $1", [first.orderId]);
  const before = await stock(ids.nethili250);

  const second = await checkout(guest(ids, { phone: "9000000036" }));
  assert.equal(second.status, "AwaitingConfirmation");
  const row = await getPool().query("SELECT hold_kind, hold_until FROM orders WHERE id = $1", [second.orderId]);
  assert.deepEqual(row.rows[0], { hold_kind: "none", hold_until: null });
  const after = await stock(ids.nethili250);
  assert.equal(after.reserved, before.reserved + 1);
  assert.equal(after.committed, before.committed);
});

test("a wrong client total is rejected", async () => {
  const ids = await resetAndSeed();
  const before = await stock(ids.nethili250);
  await assert.rejects(
    () => checkout(guest(ids, { phone: "9000000009", clientTotalPaise: 1 })),
    (error: unknown) => error instanceof DomainError && error.code === "TOTAL",
  );
  assert.deepEqual(await stock(ids.nethili250), before);
  const orders = await getPool().query("SELECT count(*)::int AS count FROM orders");
  assert.equal(Number(orders.rows[0].count), 0);
});

test("a waiting COD order never expires and staff can confirm it after the slot cutoff", async () => {
  const ids = await resetAndSeed();
  const created = await checkout(guest(ids, { phone: "9000000011" }));
  assert.equal(created.status, "AwaitingConfirmation");
  assert.equal(created.holdUntil, null);

  const legacy = await checkout(guest(ids, { phone: "9000000012" }));
  await getPool().query(
    "UPDATE orders SET hold_kind = 'cod', hold_until = now() - interval '1 minute' WHERE id = $1",
    [legacy.orderId],
  );
  await getPool().query("UPDATE slots SET cutoff_at = now() - interval '1 minute' WHERE id = $1", [ids.slot]);
  await assert.rejects(
    () => checkout(guest(ids, { phone: "9000000037" })),
    (error: unknown) => error instanceof DomainError && error.code === "SLOT",
  );

  const muchLater = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);
  for (const now of [new Date(), muchLater]) {
    assert.equal(await countExpiredHolds(now), 0);
    assert.equal((await releaseAllExpiredHolds(now)).totalReleased, 0);
  }
  const waiting = await getPool().query("SELECT status FROM orders ORDER BY id");
  assert.deepEqual(waiting.rows.map((row) => row.status), ["AwaitingConfirmation", "AwaitingConfirmation"]);
  assert.equal((await stock(ids.nethili250)).reserved, 2);

  for (const order of [created, legacy]) {
    await withTx((client) => transitionOrder(client, {
      orderId: order.orderId,
      to: "Confirmed",
      actor: "owner@example.com",
      reason: "confirmed late",
      now: muchLater,
    }));
  }
  const confirmed = await getPool().query("SELECT status FROM orders ORDER BY id");
  assert.deepEqual(confirmed.rows.map((row) => row.status), ["Confirmed", "Confirmed"]);
  const after = await stock(ids.nethili250);
  assert.equal(after.reserved, 0);
  assert.equal(after.committed, 2);
});

test("cancelling a waiting COD order releases its stock and slot", async () => {
  const ids = await resetAndSeed();
  await getPool().query("UPDATE slots SET capacity = 1 WHERE id = $1", [ids.slot]);
  const before = await stock(ids.nethili250);

  for (const legacy of [false, true]) {
    const created = await checkout(guest(ids, { phone: "9000000038" }));
    if (legacy) {
      await getPool().query(
        "UPDATE orders SET hold_kind = 'cod', hold_until = now() - interval '1 minute' WHERE id = $1",
        [created.orderId],
      );
    }
    assert.equal((await stock(ids.nethili250)).reserved, before.reserved + 1);
    await assert.rejects(
      () => checkout(guest(ids, { phone: "9000000039" })),
      (error: unknown) => error instanceof DomainError && error.code === "SLOT",
    );
    await withTx((client) => transitionOrder(client, {
      orderId: created.orderId,
      to: "Cancelled",
      actor: "owner@example.com",
      reason: "Cancelled by staff",
      disposition: "hold",
    }));
    assert.deepEqual(await stock(ids.nethili250), before);
  }
  // The next checkout in the loop and this one prove the slot was freed.
  const next = await checkout(guest(ids, { phone: "9000000039" }));
  assert.equal(next.status, "AwaitingConfirmation");
});

test("reconfirm reacquires stock at the frozen total", async () => {
  const ids = await resetAndSeed();
  await getPool().query("UPDATE settings SET online_payments_enabled = true WHERE id = 1");
  const late = await checkout(guest(ids, { phone: "9000000013", channel: "online" }));
  await attachGatewayOrder(late.orderId, "order_reconfirm");
  await getPool().query("UPDATE orders SET hold_until = now() - interval '1 minute' WHERE id = $1", [late.orderId]);
  const body = capture("pay_reconfirm", "order_reconfirm", late.totalPaise);
  await handleWebhook(body, webhookSignature(body, secret), "evt_reconfirm", secret);
  await getPool().query("UPDATE variants SET price_paise = 1 WHERE id = $1", [ids.nethili250]);
  await withTx((client) => transitionOrder(client, {
    orderId: late.orderId,
    to: "Confirmed",
    actor: "owner@example.com",
    reason: "stock and slot available again",
  }));
  const row = await getPool().query<{ status: string; total_paise: number; needs_review: boolean }>(
    "SELECT status, total_paise, needs_review FROM orders WHERE id = $1",
    [late.orderId],
  );
  assert.equal(row.rows[0].status, "Confirmed");
  assert.equal(row.rows[0].needs_review, false);
  assert.equal(row.rows[0].total_paise, late.totalPaise);
  assert.equal((await stock(ids.nethili250)).committed, 1);

  const blocked = await checkout(guest(ids, { phone: "9000000014", channel: "online" }));
  await attachGatewayOrder(blocked.orderId, "order_short");
  await getPool().query("UPDATE orders SET hold_until = now() - interval '1 minute' WHERE id = $1", [blocked.orderId]);
  const shortBody = capture("pay_short", "order_short", blocked.totalPaise);
  await handleWebhook(shortBody, webhookSignature(shortBody, secret), "evt_short", secret);
  await getPool().query(
    "UPDATE variants SET on_hand = 1, reserved = 0, committed = 1 WHERE id = $1",
    [ids.nethili250],
  );
  await assert.rejects(
    () => withTx((client) => transitionOrder(client, {
      orderId: blocked.orderId,
      to: "Confirmed",
      actor: "owner@example.com",
      reason: "no stock",
    })),
    (error: unknown) => error instanceof DomainError && error.code === "STOCK",
  );
  const still = await getPool().query("SELECT status, needs_review FROM orders WHERE id = $1", [blocked.orderId]);
  assert.equal(still.rows[0].status, "Cancelled");
  assert.equal(still.rows[0].needs_review, true);
});

test("an owner cannot confirm an online order before a verified capture", async () => {
  const ids = await resetAndSeed();
  await getPool().query("UPDATE settings SET online_payments_enabled = true WHERE id = 1");
  const created = await checkout(guest(ids, { phone: "9000000016", channel: "online" }));
  await attachGatewayOrder(created.orderId, "order_unpaid");
  const headers = await ownerHeaders();
  const rejected = await transitionPost(new Request("http://local/api/orders/transitions", {
    method: "POST",
    headers,
    body: JSON.stringify({ orderId: created.orderId, to: "Confirmed" }),
  }));
  assert.equal(rejected.status, 409);
  const pending = await getPool().query("SELECT status, payment_status FROM orders WHERE id = $1", [created.orderId]);
  assert.equal(pending.rows[0].status, "PendingPayment");
  assert.equal(pending.rows[0].payment_status, "Pending");
  assert.equal((await stock(ids.nethili250)).reserved, 1);

  const body = capture("pay_verified", "order_unpaid", created.totalPaise);
  const captured = await handleWebhook(body, webhookSignature(body, secret), "evt_verified", secret);
  assert.equal(captured.outcome, "confirmed");
  const paid = await getPool().query("SELECT status, payment_status FROM orders WHERE id = $1", [created.orderId]);
  assert.equal(paid.rows[0].status, "Confirmed");
  assert.equal(paid.rows[0].payment_status, "Paid");
  assert.equal((await stock(ids.nethili250)).committed, 1);
});

test("a mismatched capture releases the hold and keeps the review", async () => {
  const ids = await resetAndSeed();
  await getPool().query("UPDATE settings SET online_payments_enabled = true WHERE id = 1");
  const created = await checkout(guest(ids, { phone: "9000000015", channel: "online", couponCode: "WELCOME10" }));
  await attachGatewayOrder(created.orderId, "order_mismatch");
  const body = capture("pay_mismatch", "order_mismatch", created.totalPaise - 1);
  const result = await handleWebhook(body, webhookSignature(body, secret), "evt_mismatch", secret);
  assert.equal(result.outcome, "mismatch");
  await getPool().query("UPDATE orders SET hold_until = now() - interval '1 minute' WHERE id = $1", [created.orderId]);
  const released = await releaseExpiredOnlineHolds();
  assert.equal(released, 1);
  const row = await getPool().query<{
    status: string;
    payment_status: string;
    needs_review: boolean;
    review_reason: string;
  }>(
    "SELECT status, payment_status, needs_review, review_reason FROM orders WHERE id = $1",
    [created.orderId],
  );
  assert.equal(row.rows[0].status, "Cancelled");
  assert.equal(row.rows[0].payment_status, "Pending");
  assert.equal(row.rows[0].needs_review, true);
  assert.match(row.rows[0].review_reason, /did not match the frozen total/);
  assert.equal((await stock(ids.nethili250)).reserved, 0);
  const held = await getPool().query(
    "SELECT count(*)::int AS count FROM orders WHERE status <> 'Cancelled'",
  );
  assert.equal(Number(held.rows[0].count), 0);
  const event = await getPool().query("SELECT event_id FROM webhook_events WHERE event_id = 'evt_mismatch'");
  assert.equal(event.rowCount, 1);
  const effect = await getPool().query(
    "SELECT gateway_payment_id FROM gateway_effects WHERE gateway_payment_id = 'pay_mismatch'",
  );
  assert.equal(effect.rowCount, 1);
});

test("a mismatched capture cannot be reconfirmed", async () => {
  const ids = await resetAndSeed();
  await getPool().query("UPDATE settings SET online_payments_enabled = true WHERE id = 1");
  const created = await checkout(guest(ids, { phone: "9000000017", channel: "online", couponCode: "WELCOME10" }));
  await attachGatewayOrder(created.orderId, "order_mismatch_reconfirm");
  const body = capture("pay_mismatch_reconfirm", "order_mismatch_reconfirm", created.totalPaise - 1);
  await handleWebhook(body, webhookSignature(body, secret), "evt_mismatch_reconfirm", secret);
  await getPool().query("UPDATE orders SET hold_until = now() - interval '1 minute' WHERE id = $1", [created.orderId]);
  assert.equal(await releaseExpiredOnlineHolds(), 1);
  const before = await stock(ids.nethili250);

  await assert.rejects(
    () => withTx((client) => transitionOrder(client, {
      orderId: created.orderId,
      to: "Confirmed",
      actor: "owner@kumari.test",
      reason: "try to reconfirm a mismatched capture",
    })),
    (error: unknown) => error instanceof DomainError && error.code === "PAYMENT",
  );

  const row = await getPool().query("SELECT status, payment_status, needs_review FROM orders WHERE id = $1", [created.orderId]);
  assert.equal(row.rows[0].status, "Cancelled");
  assert.equal(row.rows[0].payment_status, "Pending");
  assert.equal(row.rows[0].needs_review, true);
  assert.deepEqual(await stock(ids.nethili250), before);
  assert.equal(before.reserved, 0);
  assert.equal(before.committed, 0);
  const held = await getPool().query("SELECT count(*)::int AS count FROM orders WHERE status <> 'Cancelled'");
  assert.equal(Number(held.rows[0].count), 0);
});

test("online payment stays off by default and its hold is capped by the slot cutoff", async () => {
  const ids = await resetAndSeed();
  await assert.rejects(
    () => checkout(guest(ids, { phone: "9000000007", channel: "online" })),
    (error: unknown) => error instanceof DomainError && error.code === "PAYMENTS",
  );
  await getPool().query("UPDATE settings SET online_payments_enabled = true, online_hold_minutes = 15 WHERE id = 1");

  const now = new Date();
  const early = await checkout(guest(ids, { phone: "9000000006", channel: "online", now }));
  assert.equal(early.holdUntil?.getTime(), now.getTime() + 15 * 60_000);

  await getPool().query("UPDATE slots SET cutoff_at = now() + interval '5 minutes' WHERE id = $1", [ids.slot]);
  const created = await checkout(guest(ids, { phone: "9000000006", channel: "online" }));
  const row = await getPool().query<{ hold_kind: string; hold_until: Date; cutoff_at: Date }>(
    `SELECT o.hold_kind, o.hold_until, s.cutoff_at FROM orders o JOIN slots s ON s.id = o.slot_id WHERE o.id = $1`,
    [created.orderId],
  );
  assert.equal(row.rows[0].hold_kind, "online");
  assert.equal(row.rows[0].hold_until.getTime(), row.rows[0].cutoff_at.getTime());

  const cod = await checkout(guest(ids, { phone: "9000000006" }));
  assert.equal(cod.holdUntil, null);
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

test("checkout requires street address and saves delivery details", async () => {
  const ids = await resetAndSeed();
  await assert.rejects(
    () => checkout(guest(ids, { phone: "9000000021", streetAddress: "   " })),
    (error: unknown) => error instanceof DomainError && error.code === "ADDRESS",
  );
  const created = await checkout(guest(ids, {
    phone: "9000000022",
    streetAddress: " 24 Beach Road, Kottar ",
    landmark: " Near Kottar Church ",
  }));
  const loaded = await readOrderByToken(created.token);
  assert.equal(loaded.deliveryPin, "629001");
  assert.equal(loaded.deliveryLocality, "Nagercoil");
  assert.equal(loaded.streetAddress, "24 Beach Road, Kottar");
  assert.equal(loaded.landmark, "Near Kottar Church");
});

async function ownerHeaders(): Promise<Record<string, string>> {
  payloadApp ??= await getPayload({ config });
  const email = "owner@kumari.test";
  const password = "owner-test-password";
  await payloadApp.delete({
    collection: "users",
    where: { email: { equals: email } },
    overrideAccess: true,
  });
  await payloadApp.create({
    collection: "users",
    data: { email, password, role: "owner" },
    overrideAccess: true,
  });
  const session = await payloadApp.login({
    collection: "users",
    data: { email, password },
  });
  return { authorization: `JWT ${session.token}` };
}

function guest(ids: Awaited<ReturnType<typeof resetAndSeed>>, over: Record<string, unknown> = {}) {
  return {
    lines: [{ kind: "variant" as const, variantId: ids.nethili250, quantity: 1 }],
    phone: "9876543210",
    customerName: "Guest",
    locality: "Nagercoil",
    pin: "629001",
    streetAddress: "24 Beach Road, Kottar",
    slotId: ids.slot,
    channel: "cod" as const,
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

async function attemptsFor(paymentId: string) {
  const result = await getPool().query(
    "SELECT status, amount_paise FROM payment_attempts WHERE gateway_payment_id = $1",
    [paymentId],
  );
  return result.rows;
}

// Stands in for the Razorpay API so no test makes a real call.
async function withGateway<T>(gateway: typeof fetch, run: () => Promise<T>): Promise<T> {
  const saved = {
    fetch: globalThis.fetch,
    keyId: process.env.RAZORPAY_KEY_ID,
    keySecret: process.env.RAZORPAY_KEY_SECRET,
  };
  globalThis.fetch = gateway;
  process.env.RAZORPAY_KEY_ID = "rzp_test_stub";
  process.env.RAZORPAY_KEY_SECRET = "stub-secret";
  try {
    return await run();
  } finally {
    globalThis.fetch = saved.fetch;
    if (saved.keyId === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = saved.keyId;
    if (saved.keySecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = saved.keySecret;
  }
}

function placeOnlineOrder(ids: Awaited<ReturnType<typeof resetAndSeed>>) {
  return checkoutPost(new Request("http://local/api/checkout", {
    method: "POST",
    body: JSON.stringify({ ...guest(ids), deliveryMode: "local", paymentMode: "ONLINE" }),
  }));
}

function payNow(body: Record<string, unknown>) {
  return payPost(new Request("http://local/api/orders/pay", { method: "POST", body: JSON.stringify(body) }));
}

function capture(paymentId: string, gatewayOrderId: string, amount: number) {
  return paymentEvent("payment.captured", paymentId, gatewayOrderId, amount);
}

function paymentEvent(event: "payment.captured" | "payment.failed", paymentId: string, gatewayOrderId: string, amount: number) {
  return JSON.stringify({
    entity: "event",
    event,
    contains: ["payment"],
    payload: {
      payment: {
        entity: { id: paymentId, order_id: gatewayOrderId, amount, currency: "INR", status: event.slice("payment.".length) },
      },
    },
  });
}
