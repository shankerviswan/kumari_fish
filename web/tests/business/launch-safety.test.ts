import "./testEnv";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { timelineForStatus } from "../../src/components/store/order-status-view";
import { courierFeeIsFree, deliveryAmountPaise, deliveryIsFree } from "../../src/lib/deliveryAmount";
import { latePaidCancelDetail } from "../../src/lib/orderStatusCopy";
import { checkout } from "../../src/server/checkout";
import { closePool, getPool, withTx } from "../../src/server/db";
import { resolveOrderReview } from "../../src/server/opsOrders";
import { readOrderByToken } from "../../src/server/orderLink";
import { attachGatewayOrder, handleWebhook } from "../../src/server/payments";
import { quoteCart } from "../../src/server/pricing";
import { webhookSignature } from "../../src/server/razorpay";
import { transitionOrder } from "../../src/server/transitions";
import { resetAndSeed, type SampleIds } from "./seed";

const secret = "launch-safety-webhook-secret";

after(async () => {
  await closePool();
});

test("a ₹0 free-delivery threshold makes delivery free once the cart has items", () => {
  assert.equal(deliveryIsFree(32000, 0), true);
  assert.equal(deliveryAmountPaise(32000, 0, 9900), 0);
  assert.equal(deliveryAmountPaise(32000, 0, null), null);
  assert.equal(courierFeeIsFree(9900, 0), true);
});

test("an empty cart does not show free delivery", () => {
  assert.equal(deliveryIsFree(0, 0), false);
  assert.equal(deliveryAmountPaise(0, 0, 9900), 9900);
});

test("a normal threshold still charges delivery below the free-above amount", () => {
  assert.equal(deliveryIsFree(32000, 120000), false);
  assert.equal(deliveryAmountPaise(32000, 120000, 9900), 9900);
  assert.equal(deliveryAmountPaise(120000, 120000, 9900), 0);
  assert.equal(courierFeeIsFree(9900, 120000), false);
  assert.equal(courierFeeIsFree(0, 120000), true);
});

test("the server already quotes free delivery when the threshold is ₹0", () => {
  const quote = quoteCart({
    lines: [
      {
        kind: "variant",
        nameEn: "Nethili Karuvadu",
        nameTa: null,
        unitPricePaise: 32000,
        quantity: 1,
        taxRateBps: 0,
        couponEligible: true,
        variantId: 1,
        comboId: null,
        components: [],
      },
    ],
    coupon: null,
    discountCapPaise: 0,
    zone: { chargePaise: 9900, freeAbovePaise: 0 },
  });
  assert.equal(quote.deliveryPaise, 0);
  assert.equal(quote.totalPaise, 32000);
});

test("a cancelled paid order tells the customer not to pay again", () => {
  const detail = latePaidCancelDetail(42);
  assert.match(detail, /order 42/i);
  assert.match(detail, /do not pay again/i);
  assert.match(detail, /shop will check/i);
  assert.doesNotMatch(detail, /will not be delivered/i);
});

test("an unpaid cancelled order still says it will not be delivered", () => {
  const timeline = timelineForStatus("Cancelled");
  assert.equal(timeline.kind, "stopped");
  if (timeline.kind === "stopped") {
    assert.equal(timeline.detail, "This order will not be delivered.");
  }
});

test("only a late capture still under review is marked as a late paid cancel", async () => {
  const ids = await resetAndSeed();
  await getPool().query("UPDATE settings SET online_payments_enabled = true WHERE id = 1");

  const late = await onlineOrder(ids, "order_late");
  await getPool().query("UPDATE orders SET hold_until = now() - interval '1 minute' WHERE id = $1", [late.orderId]);
  const lateResult = await capture("pay_late", "order_late", late.totalPaise);
  assert.equal(lateResult.outcome, "needs_review");
  const latePayload = await readOrderByToken(late.token);
  assert.equal(latePayload.status, "Cancelled");
  assert.equal(latePayload.paymentStatus, "Paid");
  assert.equal(latePayload.latePaidCancel, true);
  assert.equal("needs_review" in latePayload, false);
  assert.equal("needsReview" in latePayload, false);

  const onTime = await onlineOrder(ids, "order_on_time");
  await capture("pay_on_time", "order_on_time", onTime.totalPaise);
  const confirmed = await readOrderByToken(onTime.token);
  assert.equal(confirmed.status, "Confirmed");
  assert.equal(confirmed.paymentStatus, "Paid");
  assert.equal(confirmed.latePaidCancel, false);

  await withTx((client) => transitionOrder(client, {
    orderId: onTime.orderId,
    to: "Cancelled",
    actor: "owner",
    reason: "shop cancelled",
    disposition: "resaleable",
  }));
  const staffCancelled = await readOrderByToken(onTime.token);
  assert.equal(staffCancelled.status, "Cancelled");
  assert.equal(staffCancelled.paymentStatus, "Paid");
  assert.equal(staffCancelled.latePaidCancel, false);

  // A mismatched capture also opens a review, but the order was paid on time.
  const mismatch = await capture("pay_mismatch", "order_on_time", onTime.totalPaise + 100);
  assert.equal(mismatch.outcome, "mismatch");
  assert.equal((await readOrderByToken(onTime.token)).latePaidCancel, false);

  await resolveOrderReview({ orderId: late.orderId, actor: "owner" });
  const cleared = await readOrderByToken(late.token);
  assert.equal(cleared.paymentStatus, "Paid");
  assert.equal(cleared.latePaidCancel, false);
});

async function onlineOrder(ids: SampleIds, gatewayOrderId: string) {
  const created = await checkout({
    channel: "online",
    slotId: ids.slot,
    pin: "629001",
    locality: "Nagercoil",
    customerName: "Guest",
    phone: "9876543210",
    streetAddress: "24 Beach Road, Kottar",
    lines: [{ kind: "variant", variantId: ids.nethili250, quantity: 1 }],
  });
  await attachGatewayOrder(created.orderId, gatewayOrderId);
  return created;
}

function capture(paymentId: string, gatewayOrderId: string, amount: number) {
  const body = JSON.stringify({
    event: "payment.captured",
    payload: {
      payment: {
        entity: { id: paymentId, order_id: gatewayOrderId, amount, currency: "INR", status: "captured" },
      },
    },
  });
  return handleWebhook(body, webhookSignature(body, secret), `evt_${paymentId}`, secret);
}
