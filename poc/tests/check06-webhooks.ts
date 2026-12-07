import assert from "node:assert/strict";
import { pool } from "../src/db.ts";
import { checkout } from "../src/checkout.ts";
import { attachGatewayOrder, handleWebhook } from "../src/payments.ts";
import { browserPaymentReturn, webhookSignature } from "../src/razorpay.ts";
import type { SampleIds } from "../src/seed.ts";
import { guest, orderOf, variantOf } from "./helpers.ts";

const SECRET = "poc-webhook-secret";

export async function runCheck06(ids: SampleIds): Promise<string> {
  const ignored = browserPaymentReturn();
  assert.equal(ignored.confirmed, false);

  const first = await checkout(guest(ids, { phone: "9711111111" }));
  await attachGatewayOrder(first.orderId, "order_race");
  const before = await variantOf(ids.nethili250);
  const body = capture("evt_same", "pay_same", "order_race", first.totalPaise);
  const parallel = await Promise.all([
    handleWebhook(body, webhookSignature(body, SECRET), SECRET),
    handleWebhook(body, webhookSignature(body, SECRET), SECRET),
  ]);
  assert.equal(parallel.filter((result) => result.duplicate).length, 1);
  const confirmed = await orderOf(first.orderId);
  assert.equal(confirmed.status, "Confirmed");
  assert.equal(confirmed.payment_status, "Paid");
  const after = await variantOf(ids.nethili250);
  assert.equal(after.committed - before.committed, 1);
  assert.equal(after.reserved - before.reserved, -1);

  const replay = await handleWebhook(body, webhookSignature(body, SECRET), SECRET);
  assert.equal(replay.duplicate, true);
  const otherEvent = capture("evt_same_payment_again", "pay_same", "order_race", first.totalPaise);
  const replayPayment = await handleWebhook(otherEvent, webhookSignature(otherEvent, SECRET), SECRET);
  assert.equal(replayPayment.applied, false);
  const still = await variantOf(ids.nethili250);
  assert.equal(still.committed, after.committed);

  const lateFail = captureFail("evt_fail_after", "pay_fail_after", "order_race", first.totalPaise);
  await handleWebhook(lateFail, webhookSignature(lateFail, SECRET), SECRET);
  const notDowngraded = await orderOf(first.orderId);
  assert.equal(notDowngraded.status, "Confirmed");
  assert.equal(notDowngraded.payment_status, "Paid");

  const second = await checkout(guest(ids, { phone: "9722222222" }));
  await attachGatewayOrder(second.orderId, "order_out");
  const failFirst = captureFail("evt_fail_first", "pay_failed_attempt", "order_out", second.totalPaise);
  await handleWebhook(failFirst, webhookSignature(failFirst, SECRET), SECRET);
  const stillHeld = await orderOf(second.orderId);
  assert.equal(stillHeld.status, "PendingPayment");
  const captureLater = capture("evt_capture_later", "pay_success_attempt", "order_out", second.totalPaise);
  const captured = await handleWebhook(captureLater, webhookSignature(captureLater, SECRET), SECRET);
  assert.equal(captured.outcome, "confirmed");

  const third = await checkout(guest(ids, { phone: "9733333333" }));
  await attachGatewayOrder(third.orderId, "order_extra");
  const primary = capture("evt_primary", "pay_primary", "order_extra", third.totalPaise);
  await handleWebhook(primary, webhookSignature(primary, SECRET), SECRET);
  const committed = (await variantOf(ids.nethili250)).committed;
  const extra = capture("evt_extra", "pay_extra", "order_extra", third.totalPaise);
  const extraResult = await handleWebhook(extra, webhookSignature(extra, SECRET), SECRET);
  assert.equal(extraResult.outcome, "extra_capture");
  const extras = await pool.query(`SELECT needs_refund FROM extra_captures WHERE gateway_payment_id = 'pay_extra'`);
  assert.equal(extras.rows[0].needs_refund, true);
  assert.equal((await variantOf(ids.nethili250)).committed, committed);
  assert.equal((await orderOf(third.orderId)).status, "Confirmed");

  const bad = capture("evt_bad", "pay_bad", "order_extra", third.totalPaise);
  await assert.rejects(handleWebhook(bad, "00".repeat(32), SECRET));
  const events = await pool.query(`SELECT count(*)::int AS count FROM webhook_events WHERE event_id = 'evt_bad'`);
  assert.equal(Number(events.rows[0].count), 0);

  return "duplicate, repeated, and out-of-order events moved stock once; a second capture was stored for refund review; a bad signature was rejected; the browser return did not confirm an order";
}

function capture(eventId: string, paymentId: string, gatewayOrderId: string, amount: number) {
  return JSON.stringify({
    id: eventId,
    event: "payment.captured",
    payload: { payment: { entity: { id: paymentId, order_id: gatewayOrderId, amount, currency: "INR", status: "captured" } } },
  });
}

function captureFail(eventId: string, paymentId: string, gatewayOrderId: string, amount: number) {
  return JSON.stringify({
    id: eventId,
    event: "payment.failed",
    payload: { payment: { entity: { id: paymentId, order_id: gatewayOrderId, amount, currency: "INR", status: "failed" } } },
  });
}
