import "./testEnv";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { closePool, getPool } from "../../src/server/db";
import { DomainError } from "../../src/server/errors";
import { checkout } from "../../src/server/checkout";
import { readOrderByToken } from "../../src/server/orderLink";
import { countExpiredHolds, listOpsOrders } from "../../src/server/ops";
import {
  reissueOrderLink,
  releaseAllExpiredHolds,
  resolveOrderReview,
} from "../../src/server/opsOrders";
import { attachGatewayOrder, handleWebhook } from "../../src/server/payments";
import { webhookSignature } from "../../src/server/razorpay";
import { resetAndSeed, type SampleIds } from "./seed";

const secret = "ops-webhook-secret";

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

test("resolveOrderReview clears needs_review, marks cancelled paid order Refunded, and clears extra_captures", async () => {
  const ids = await resetAndSeed();
  await getPool().query("UPDATE settings SET online_payments_enabled = true WHERE id = 1");
  const now = new Date();
  const created = await checkout(guestOrder(ids, { channel: "online", now }));
  await attachGatewayOrder(created.orderId, "order_late_01");

  // Simulate late payment capture after hold expired -> cancels order & sets needs_review=true, payment_status='Paid'
  const afterHold = new Date(now.getTime() + 20 * 60 * 1000);
  const body = JSON.stringify({
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: "pay_late_01",
          order_id: "order_late_01",
          amount: created.totalPaise,
          currency: "INR",
          status: "captured",
        },
      },
    },
  });
  const hook = await handleWebhook(body, webhookSignature(body, secret), "evt_late_01", secret, afterHold);
  assert.equal(hook.outcome, "needs_review");

  // Add an extra_captures row to verify it also gets cleared on refund resolution
  await getPool().query(
    `INSERT INTO extra_captures (order_id, gateway_payment_id, amount_paise, needs_refund)
     VALUES ($1, 'pay_extra_01', $2, true)`,
    [created.orderId, created.totalPaise],
  );

  const resolved = await resolveOrderReview({
    orderId: created.orderId,
    actor: "owner@kumarifish.local",
    markRefunded: true,
    note: "rfnd_12345",
  });
  assert.equal(resolved.paymentStatus, "Refunded");
  assert.equal(resolved.needsReview, false);
  assert.equal(resolved.extraCapturesCleared, 1);

  const orderRow = await getPool().query<{
    payment_status: string;
    needs_review: boolean;
    review_reason: string | null;
  }>(`SELECT payment_status, needs_review, review_reason FROM orders WHERE id = $1`, [
    created.orderId,
  ]);
  assert.equal(orderRow.rows[0]?.payment_status, "Refunded");
  assert.equal(orderRow.rows[0]?.needs_review, false);
  assert.equal(orderRow.rows[0]?.review_reason, null);

  const extraRow = await getPool().query<{ needs_refund: boolean }>(
    `SELECT needs_refund FROM extra_captures WHERE order_id = $1`,
    [created.orderId],
  );
  assert.equal(extraRow.rows[0]?.needs_refund, false);

  const auditRow = await getPool().query<{ action: string }>(
    `SELECT action FROM audit_log WHERE entity = 'order' AND entity_id = $1 AND action = 'refund_resolved'`,
    [String(created.orderId)],
  );
  assert.equal(auditRow.rowCount, 1);

  // Calling resolve again on an already-resolved order should reject cleanly
  await assert.rejects(
    () =>
      resolveOrderReview({
        orderId: created.orderId,
        actor: "owner@kumarifish.local",
        markRefunded: true,
      }),
    (error: unknown) => error instanceof DomainError && error.code === "ORDER",
  );
});

test("reissueOrderLink replaces the previous token and returns a working status link", async () => {
  const ids = await resetAndSeed();
  const created = await checkout(guestOrder(ids));

  const original = await readOrderByToken(created.token);
  assert.equal(original.orderId, created.orderId);

  const reissued = await reissueOrderLink({
    orderId: created.orderId,
    actor: "staff@kumarifish.local",
  });
  assert.notEqual(reissued.token, created.token);
  assert.equal(reissued.path, `/en/orders/${reissued.token}`);

  // Old token is now invalid
  await assert.rejects(
    () => readOrderByToken(created.token),
    (error: unknown) => error instanceof DomainError && error.code === "LINK",
  );

  // New token resolves to the order
  const updated = await readOrderByToken(reissued.token);
  assert.equal(updated.orderId, created.orderId);

  const auditRow = await getPool().query<{ action: string }>(
    `SELECT action FROM audit_log WHERE entity = 'order' AND entity_id = $1 AND action = 'reissue_link'`,
    [String(created.orderId)],
  );
  assert.equal(auditRow.rowCount, 1);
});

test("releaseAllExpiredHolds releases expired online holds, restores stock, and leaves COD waiting", async () => {
  const ids = await resetAndSeed();
  await getPool().query("UPDATE settings SET online_payments_enabled = true WHERE id = 1");
  const now = new Date();
  const onlineOrder = await checkout(guestOrder(ids, { channel: "online", now }));
  const codOrder = await checkout(guestOrder(ids, { channel: "cod", now }));
  // A deadline saved before COD expiry was removed must be ignored and hidden.
  await getPool().query(
    "UPDATE orders SET hold_kind = 'cod', hold_until = $2 WHERE id = $1",
    [codOrder.orderId, new Date(now.getTime() + 180 * 60 * 1000)],
  );
  const listed = await listOpsOrders();
  assert.ok(listed.find((order) => order.id === onlineOrder.orderId)?.holdUntil);
  assert.equal(listed.find((order) => order.id === codOrder.orderId)?.holdUntil, null);

  const beforeExpired = await countExpiredHolds(now);
  assert.equal(beforeExpired, 0);

  const later = new Date(now.getTime() + 180 * 60 * 1000);
  assert.equal(await countExpiredHolds(later), 1);

  const result = await releaseAllExpiredHolds(later);
  assert.deepEqual(result, { onlineReleased: 1, totalReleased: 1 });
  assert.equal(await countExpiredHolds(later), 0);

  const statuses = await getPool().query<{ id: number; status: string }>(
    `SELECT id, status FROM orders WHERE id IN ($1, $2) ORDER BY id`,
    [onlineOrder.orderId, codOrder.orderId],
  );
  assert.deepEqual(
    statuses.rows.map((r) => r.status),
    ["Cancelled", "AwaitingConfirmation"],
  );

  const stock = await getPool().query<{ reserved: number; committed: number }>(
    `SELECT reserved, committed FROM variants WHERE id = $1`,
    [ids.nethili250],
  );
  assert.equal(Number(stock.rows[0]?.reserved), 1);
  assert.equal(Number(stock.rows[0]?.committed), 0);
});
