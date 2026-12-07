import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { pool, withTx } from "../src/db.ts";
import { DomainError } from "../src/errors.ts";
import { applyInventory } from "../src/inventory.ts";
import { checkout, comboIsAvailable } from "../src/checkout.ts";
import {
  cancelOrder,
  markDelivered,
  markFailedDelivery,
  markOutForDelivery,
  markPacked,
  ownerConfirmCod,
} from "../src/fulfilment.ts";
import { productName, screenText } from "../src/i18n.ts";
import { readOrderByToken } from "../src/orderLink.ts";
import { attachGatewayOrder, handleWebhook, retryOnlinePayment } from "../src/payments.ts";
import { browserPaymentReturn, checkoutSignature, createRazorpayOrder, verifyCheckoutSignature, webhookSignature } from "../src/razorpay.ts";
import { resetSample } from "../src/seed.ts";
import { runCheck03 } from "./check03-last-unit.ts";
import { runCheck04 } from "./check04-hold-expiry.ts";
import { runCheck06 } from "./check06-webhooks.ts";
import { runCheck07 } from "./check07-late-payment.ts";
import { runCheck10 } from "./check10-slot-coupon.ts";
import { assertStockMatchesMovements, expectCode, guest, movementDelta, orderOf, variantOf } from "./helpers.ts";

after(async () => {
  await pool.end();
});

describe("disposable technical PoC", { concurrency: 1 }, () => {
  test("check 1 variant stock and movements", async () => {
    const ids = await resetSample();
    await pool.query(`DELETE FROM inventory_movements WHERE variant_id = $1`, [ids.nethili500]);
    await pool.query(`UPDATE variants SET on_hand = 0, reserved = 0, committed = 0 WHERE id = $1`, [ids.nethili500]);
    await withTx((client) => applyInventory(client, {
      variantId: ids.nethili500, type: "received", quantity: 5, reason: "opening stock", actor: "owner",
    }));

    const first = await checkout(guest(ids, { channel: "cod", phone: "9011111111", lines: [{ kind: "variant", variantId: ids.nethili500, quantity: 1 }] }));
    assert.equal(first.status, "AwaitingConfirmation");
    await ownerConfirmCod(first.orderId);
    await markPacked(first.orderId);
    await markOutForDelivery(first.orderId);
    const beforeFail = (await movementDelta(ids.nethili500)).count;
    await markFailedDelivery(first.orderId);
    assert.equal((await orderOf(first.orderId)).status, "FailedDelivery");
    assert.equal((await movementDelta(ids.nethili500)).count, beforeFail);
    assert.equal((await variantOf(ids.nethili500)).committed, 1);
    await markOutForDelivery(first.orderId);
    assert.equal((await movementDelta(ids.nethili500)).count, beforeFail);
    await markDelivered(first.orderId);
    assert.equal((await variantOf(ids.nethili500)).on_hand, 4);
    assert.equal((await variantOf(ids.nethili500)).committed, 0);

    const resale = await checkout(guest(ids, { channel: "cod", phone: "9011111112", lines: [{ kind: "variant", variantId: ids.nethili500, quantity: 1 }] }));
    await ownerConfirmCod(resale.orderId);
    await cancelOrder(resale.orderId, "resaleable");
    assert.equal((await variantOf(ids.nethili500)).on_hand, 4);
    assert.equal((await variantOf(ids.nethili500)).committed, 0);

    const damaged = await checkout(guest(ids, { channel: "cod", phone: "9011111113", lines: [{ kind: "variant", variantId: ids.nethili500, quantity: 1 }] }));
    await ownerConfirmCod(damaged.orderId);
    await markPacked(damaged.orderId);
    await markOutForDelivery(damaged.orderId);
    await markFailedDelivery(damaged.orderId);
    await cancelOrder(damaged.orderId, "damaged");
    assert.equal((await variantOf(ids.nethili500)).on_hand, 3);

    await withTx((client) => applyInventory(client, {
      variantId: ids.nethili500, type: "damage_sellable", quantity: 1, reason: "jar broken", actor: "owner",
    }));
    const stock = await variantOf(ids.nethili500);
    assert.equal(stock.on_hand, 2);
    assert.equal(stock.reserved, 0);
    assert.equal(stock.committed, 0);
    assertStockMatchesMovements(stock, await movementDelta(ids.nethili500));
    const types = await pool.query<{ movement_type: string }>(
      `SELECT DISTINCT movement_type FROM inventory_movements WHERE variant_id = $1`,
      [ids.nethili500],
    );
    assert.deepEqual(types.rows.map((row) => row.movement_type).sort(), [
      "cancel_resaleable", "confirm", "damage_committed", "damage_sellable", "deliver", "received", "reserve",
    ].sort());

    const before = await variantOf(ids.nethili250);
    const beforeCount = (await movementDelta(ids.nethili250)).count;
    await assert.rejects(withTx(async (client) => {
      await applyInventory(client, {
        variantId: ids.nethili250, type: "reserve", quantity: 1, reason: "will roll back", actor: "test",
      });
      throw new Error("boom");
    }));
    assert.deepEqual(await variantOf(ids.nethili250), before);
    assert.equal((await movementDelta(ids.nethili250)).count, beforeCount);
    console.log("CHECK 1 PASS stock counters match movement deltas; failed delivery kept stock committed; resaleable and damaged cancels followed the counter rules");
  });

  test("check 2 fixed combo", async () => {
    const ids = await resetSample();
    assert.equal(await comboIsAvailable(ids.coastalBox), true);
    const bought = await checkout(guest(ids, {
      phone: "9022222221",
      lines: [{ kind: "combo", comboId: ids.coastalBox, quantity: 1 }],
    }));
    assert.equal((await variantOf(ids.nethili250)).reserved, 1);
    assert.equal((await variantOf(ids.vanjaram250)).reserved, 1);
    const moves = await pool.query(
      `SELECT count(*)::int AS count FROM inventory_movements WHERE order_id = $1 AND movement_type = 'reserve'`,
      [bought.orderId],
    );
    assert.equal(Number(moves.rows[0].count), 2);

    await pool.query(`UPDATE variants SET on_hand = reserved WHERE id = $1`, [ids.vanjaram250]);
    assert.equal(await comboIsAvailable(ids.coastalBox), false);
    const nethili = await variantOf(ids.nethili250);
    await expectCode(() => checkout(guest(ids, {
      phone: "9022222222",
      lines: [{ kind: "combo", comboId: ids.coastalBox, quantity: 1 }],
    })), "STOCK");
    assert.deepEqual(await variantOf(ids.nethili250), nethili);

    await assert.rejects(withTx(async (client) => {
      await applyInventory(client, {
        variantId: ids.nethili250, type: "reserve", quantity: 1, reason: "partial", actor: "test",
      });
      await applyInventory(client, {
        variantId: ids.vanjaram250, type: "reserve", quantity: 100, reason: "partial", actor: "test",
      });
    }));
    assert.deepEqual(await variantOf(ids.nethili250), nethili);
    console.log("CHECK 2 PASS combo reserved both components together; a short component left the other untouched");
  });

  test("check 3 last unit race", { timeout: 180_000 }, async () => {
    const ids = await resetSample();
    const evidence = await runCheck03(ids);
    console.log(`CHECK 3 PASS ${evidence}`);
  });

  test("check 4 hold and expiry", async () => {
    const ids = await resetSample();
    const evidence = await runCheck04(ids);
    console.log(`CHECK 4 PASS ${evidence}`);
  });

  test("check 5 razorpay credentials", async () => {
    const signature = checkoutSignature("order_local", "pay_local", "local-secret");
    assert.equal(verifyCheckoutSignature({
      orderId: "order_local",
      paymentId: "pay_local",
      signature,
      secret: "local-secret",
    }), true);
    assert.equal(browserPaymentReturn().confirmed, false);
    await assert.rejects(
      () => createRazorpayOrder(21000, "poc-receipt"),
      (error: unknown) => error instanceof DomainError && error.code === "RAZORPAY_CREDENTIALS_MISSING",
    );
    console.log("CHECK 5 BLOCKED RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are not set, so no Razorpay test-mode order was created");
  });

  test("check 6 webhook problems", async () => {
    const ids = await resetSample();
    const evidence = await runCheck06(ids);
    console.log(`CHECK 6 PASS ${evidence}`);
  });

  test("check 7 late payment", async () => {
    const ids = await resetSample();
    const evidence = await runCheck07(ids);
    console.log(`CHECK 7 PASS ${evidence}`);
  });

  test("check 8 failed payment retry", async () => {
    const ids = await resetSample();
    const created = await checkout(guest(ids, { phone: "9088888881" }));
    await attachGatewayOrder(created.orderId, "order_retry");
    const failed = JSON.stringify({
      id: "evt_retry_fail",
      event: "payment.failed",
      payload: { payment: { entity: { id: "pay_retry_fail", order_id: "order_retry", amount: created.totalPaise, currency: "INR", status: "failed" } } },
    });
    await handleWebhook(failed, webhookSignature(failed, "poc-webhook-secret"), "poc-webhook-secret");
    const held = await orderOf(created.orderId);
    assert.equal(held.status, "PendingPayment");
    assert.equal(held.total_paise, created.totalPaise);
    assert.equal((await variantOf(ids.nethili250)).reserved, 1);
    await pool.query(`UPDATE variants SET price_paise = 50 WHERE id = $1`, [ids.nethili250]);
    const retry = await retryOnlinePayment(created.orderId);
    assert.equal(retry.totalPaise, created.totalPaise);
    await pool.query(`UPDATE orders SET hold_until = now() - interval '1 minute' WHERE id = $1`, [created.orderId]);
    const late = JSON.stringify({
      id: "evt_retry_late",
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_retry_late", order_id: "order_retry", amount: created.totalPaise, currency: "INR", status: "captured" } } },
    });
    const result = await handleWebhook(late, webhookSignature(late, "poc-webhook-secret"), "poc-webhook-secret");
    assert.equal(result.outcome, "needs_review");
    const finalOrder = await orderOf(created.orderId);
    assert.equal(finalOrder.status, "Cancelled");
    assert.equal(finalOrder.payment_status, "Paid");
    assert.equal(finalOrder.needs_review, true);
    assert.equal(finalOrder.total_paise, created.totalPaise);
    assert.equal((await variantOf(ids.nethili250)).reserved, 0);
    const next = await checkout(guest(ids, { phone: "9088888882" }));
    assert.equal(next.totalPaise, 50 + 3000);
    console.log("CHECK 8 PASS failure kept the hold and frozen total; capture after the deadline, before the expiry job, was NeedsReview and released the unit");
  });

  test("check 9 delivery charge", async () => {
    const ids = await resetSample();
    const core = await checkout(guest(ids, { phone: "9099990001", locality: "Nagercoil", pin: "629001" }));
    assert.equal(core.deliveryPaise, 3000);
    assert.equal(core.totalPaise, 21000);
    const outer = await checkout(guest(ids, { phone: "9099990002", locality: "Marthandam", pin: "629165" }));
    assert.equal(outer.deliveryPaise, 5000);
    const kottar = await checkout(guest(ids, { phone: "9099990003", locality: "Kottar", pin: "629002" }));
    assert.equal(kottar.deliveryPaise, 3000);
    await expectCode(() => checkout(guest(ids, { phone: "9099990004", locality: "Chennai", pin: "600001" })), "ZONE");
    await expectCode(() => checkout(guest(ids, { phone: "9099990005", locality: "Nagercoil", pin: "629165" })), "ZONE");
    await pool.query(`UPDATE zones SET charge_paise = 4500 WHERE id = $1`, [ids.zoneA]);
    const repriced = await checkout(guest(ids, { phone: "9099990006", locality: "kottar", pin: "629002" }));
    assert.equal(repriced.deliveryPaise, 4500);
    assert.equal((await orderOf(core.orderId)).delivery_paise, 3000);
    await pool.query(`UPDATE variants SET price_paise = 50000 WHERE id = $1`, [ids.nethili250]);
    const free = await checkout(guest(ids, { phone: "9099990007" }));
    assert.equal(free.deliveryPaise, 0);
    assert.equal(free.totalPaise, 50000);
    await pool.query(`UPDATE variants SET price_paise = 49999 WHERE id = $1`, [ids.nethili250]);
    const charged = await checkout(guest(ids, { phone: "9099990008" }));
    assert.equal(charged.deliveryPaise, 4500);
    assert.equal(charged.totalPaise, 54499);
    console.log("CHECK 9 PASS locality plus PIN selected the zone charge from data; an unknown pair was refused; the free-delivery boundary held");
  });

  test("check 10 slot and coupon limits", { timeout: 120_000 }, async () => {
    const ids = await resetSample();
    const evidence = await runCheck10(ids);
    console.log(`CHECK 10 PASS ${evidence}`);
  });

  test("check 11 price snapshot and fixture tax", async () => {
    const ids = await resetSample();
    await pool.query(
      `INSERT INTO coupons (code, discount_type, discount_value, min_eligible_paise, usage_limit)
       VALUES ('FLAT100', 'flat', 10000, 0, 5), ('FLAT101', 'flat', 10001, 0, 5)`,
    );
    await pool.query(`UPDATE variants SET price_paise = 60000, tax_rate_bps = 500 WHERE id = $1`, [ids.nethili250]);
    const atThreshold = await checkout(guest(ids, { phone: "9111110001", couponCode: "FLAT100", clientTotalPaise: 1 }));
    assert.equal(atThreshold.discountPaise, 10000);
    assert.equal(atThreshold.deliveryPaise, 0);
    assert.equal(atThreshold.taxPaise, 2381);
    assert.equal(atThreshold.totalPaise, 50000);
    const below = await checkout(guest(ids, { phone: "9111110002", couponCode: "FLAT101" }));
    assert.equal(below.discountPaise, 10001);
    assert.equal(below.deliveryPaise, 3000);
    assert.equal(below.taxPaise, 2381);
    assert.equal(below.totalPaise, 52999);

    await pool.query(`UPDATE combos SET price_paise = 90000, tax_rate_bps = 500 WHERE id = $1`, [ids.coastalBox]);
    await pool.query(`UPDATE variants SET price_paise = 20000, tax_rate_bps = 1200 WHERE id = $1`, [ids.vanjaram250]);
    const mixed = await checkout(guest(ids, {
      phone: "9111110003",
      couponCode: "WELCOME10",
      lines: [
        { kind: "combo", comboId: ids.coastalBox, quantity: 1 },
        { kind: "variant", variantId: ids.vanjaram250, quantity: 1 },
      ],
    }));
    assert.equal(mixed.itemsPaise, 110000);
    assert.equal(mixed.discountPaise, 2000);
    assert.equal(mixed.deliveryPaise, 0);
    assert.equal(mixed.taxPaise, 6215);
    assert.equal(mixed.totalPaise, 108000);
    const lines = await pool.query<{ line_kind: string; tax_paise: number; discount_paise: number }>(
      `SELECT line_kind, tax_paise, discount_paise FROM order_lines WHERE order_id = $1 ORDER BY line_kind`,
      [mixed.orderId],
    );
    assert.deepEqual(lines.rows, [
      { line_kind: "combo", tax_paise: 4286, discount_paise: 0 },
      { line_kind: "variant", tax_paise: 1929, discount_paise: 2000 },
    ]);

    await pool.query(`UPDATE variants SET price_paise = 1 WHERE id = $1`, [ids.nethili250]);
    assert.equal((await orderOf(atThreshold.orderId)).total_paise, 50000);
    await attachGatewayOrder(atThreshold.orderId, "order_frozen");
    const retry = await retryOnlinePayment(atThreshold.orderId);
    assert.equal(retry.totalPaise, 50000);
    console.log("CHECK 11 PASS frozen totals survived a price change; inclusive fixture tax and the post-discount free-delivery boundary matched to the paise");
  });

  test("check 12 order link", async () => {
    const ids = await resetSample();
    const created = await checkout(guest(ids, { phone: "9122220001" }));
    assert.equal(created.token.length, 43);
    const seen = await readOrderByToken(created.token);
    assert.equal(seen.orderId, created.orderId);
    assert.equal(seen.totalPaise, created.totalPaise);
    await expectCode(() => readOrderByToken(String(created.orderId)), "LINK");
    await expectCode(() => readOrderByToken("a".repeat(43)), "LINK");
    const expiry = await pool.query<{ expires_at: Date }>(
      `SELECT expires_at FROM order_tokens WHERE order_id = $1`,
      [created.orderId],
    );
    await expectCode(
      () => readOrderByToken(created.token, new Date(expiry.rows[0].expires_at.getTime() + 1000)),
      "LINK",
    );
    const other = await checkout(guest(ids, { phone: "9122220002" }));
    assert.notEqual(other.token, created.token);
    console.log("CHECK 12 PASS the guest link resolved without login, a guess failed, and the link expired");
  });

  test("check 13 languages", async () => {
    const ids = await resetSample();
    assert.equal(await screenText("checkout.title", "en"), "Checkout");
    assert.equal(await screenText("checkout.title", "ta"), "செக்அவுட்");
    assert.equal(await productName(ids.nethili, "en"), "Nethili Karuvadu");
    assert.equal(await productName(ids.nethili, "ta"), "நெத்திலி கருவாடு");
    assert.equal(await productName(ids.vanjaram, "ta"), "Vanjaram Oorugai");
    console.log("CHECK 13 PASS English and Tamil came from data; a missing Tamil product name fell back to English");
  });
});
