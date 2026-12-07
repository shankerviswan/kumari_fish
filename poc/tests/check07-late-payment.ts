import assert from "node:assert/strict";
import { pool } from "../src/db.ts";
import { checkout } from "../src/checkout.ts";
import { confirmRefund, reconfirmLatePayment } from "../src/fulfilment.ts";
import { releaseExpiredOnlineHolds } from "../src/jobs.ts";
import { attachGatewayOrder, handleWebhook } from "../src/payments.ts";
import { webhookSignature } from "../src/razorpay.ts";
import type { SampleIds } from "../src/seed.ts";
import { expectCode, guest, orderOf, variantOf } from "./helpers.ts";

const SECRET = "poc-webhook-secret";

export async function runCheck07(ids: SampleIds): Promise<string> {
  await pool.query(
    `INSERT INTO coupons (code, discount_type, discount_value, min_eligible_paise, usage_limit)
     VALUES ('ONCE', 'flat', 1000, 0, 1)`,
  );
  const first = await checkout(guest(ids, { phone: "9611111111", couponCode: "ONCE" }));
  assert.equal(first.discountPaise, 1000);
  await attachGatewayOrder(first.orderId, "order_late_coupon");
  await pool.query(`UPDATE orders SET hold_until = now() - interval '1 minute' WHERE id = $1`, [first.orderId]);
  await releaseExpiredOnlineHolds();
  const late = capture("evt_late_coupon", "pay_late_coupon", "order_late_coupon", first.totalPaise);
  const reviewed = await handleWebhook(late, webhookSignature(late, SECRET), SECRET);
  assert.equal(reviewed.outcome, "needs_review");
  const flagged = await orderOf(first.orderId);
  assert.equal(flagged.payment_status, "Paid");
  assert.equal(flagged.needs_review, true);
  assert.equal(flagged.status, "Cancelled");

  const second = await checkout(guest(ids, { phone: "9622222222", couponCode: "ONCE" }));
  await attachGatewayOrder(second.orderId, "order_takes_coupon");
  const took = capture("evt_takes_coupon", "pay_takes_coupon", "order_takes_coupon", second.totalPaise);
  assert.equal((await handleWebhook(took, webhookSignature(took, SECRET), SECRET)).outcome, "confirmed");
  const takenStock = await variantOf(ids.nethili250);

  await expectCode(() => reconfirmLatePayment(first.orderId), "COUPON");
  const stillReviewed = await orderOf(first.orderId);
  assert.equal(stillReviewed.status, "Cancelled");
  assert.equal(stillReviewed.needs_review, true);
  assert.deepEqual(await variantOf(ids.nethili250), takenStock);

  await confirmRefund(first.orderId);
  const refunded = await orderOf(first.orderId);
  assert.equal(refunded.payment_status, "Refunded");
  assert.equal(refunded.status, "Cancelled");
  await expectCode(() => confirmRefund(first.orderId), "PAYMENT");

  const open = await checkout(guest(ids, { phone: "9633333333", lines: [{ kind: "variant", variantId: ids.nethili500, quantity: 1 }] }));
  const frozen = open.totalPaise;
  await attachGatewayOrder(open.orderId, "order_reconfirm");
  await pool.query(`UPDATE orders SET hold_until = now() - interval '1 minute' WHERE id = $1`, [open.orderId]);
  await releaseExpiredOnlineHolds();
  const reopen = capture("evt_reconfirm", "pay_reconfirm", "order_reconfirm", frozen);
  await handleWebhook(reopen, webhookSignature(reopen, SECRET), SECRET);
  await pool.query(`UPDATE variants SET price_paise = 111 WHERE id = $1`, [ids.nethili500]);
  await reconfirmLatePayment(open.orderId);
  const reconfirmed = await orderOf(open.orderId);
  assert.equal(reconfirmed.status, "Confirmed");
  assert.equal(reconfirmed.needs_review, false);
  assert.equal(reconfirmed.total_paise, frozen);
  assert.equal((await variantOf(ids.nethili500)).committed, 1);

  const freshSlot = await pool.query<{ id: number }>(
    `INSERT INTO slots (name, capacity, cutoff_at) VALUES ('One seat', 1, now() + interval '1 day') RETURNING id`,
  );
  const blocked = await checkout(guest(ids, { phone: "9644444444", slotId: freshSlot.rows[0].id }));
  await attachGatewayOrder(blocked.orderId, "order_slot_block");
  await pool.query(`UPDATE orders SET hold_until = now() - interval '1 minute' WHERE id = $1`, [blocked.orderId]);
  await releaseExpiredOnlineHolds();
  const slotEvent = capture("evt_slot_block", "pay_slot_block", "order_slot_block", blocked.totalPaise);
  await handleWebhook(slotEvent, webhookSignature(slotEvent, SECRET), SECRET);
  await checkout(guest(ids, {
    phone: "9655555555",
    slotId: freshSlot.rows[0].id,
    lines: [{ kind: "variant", variantId: ids.nethili500, quantity: 1 }],
  }));
  await expectCode(() => reconfirmLatePayment(blocked.orderId), "SLOT");

  return "late capture was Paid and NeedsReview; reconfirm failed after the last coupon use and the refund was recorded; reconfirm succeeded at the frozen total when stock, slot, and coupon were free; a full slot blocked reconfirm";
}

function capture(eventId: string, paymentId: string, gatewayOrderId: string, amount: number) {
  return JSON.stringify({
    id: eventId,
    event: "payment.captured",
    payload: { payment: { entity: { id: paymentId, order_id: gatewayOrderId, amount, currency: "INR", status: "captured" } } },
  });
}
