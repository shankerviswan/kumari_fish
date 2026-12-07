import assert from "node:assert/strict";
import { pool } from "../src/db.ts";
import { checkout } from "../src/checkout.ts";
import { forceReleaseHold, markDelivered, markOutForDelivery, markPacked, ownerConfirmCod } from "../src/fulfilment.ts";
import { releaseExpiredOnlineHolds } from "../src/jobs.ts";
import type { SampleIds } from "../src/seed.ts";
import { guest, orderOf, variantOf } from "./helpers.ts";

export async function runCheck04(ids: SampleIds): Promise<string> {
  const online = await checkout(guest(ids, { phone: "9811111111" }));
  const cod = await checkout(guest(ids, { phone: "9822222222", channel: "cod", lines: [{ kind: "variant", variantId: ids.nethili500, quantity: 1 }] }));
  await pool.query(`UPDATE orders SET hold_until = now() - interval '1 minute' WHERE id = ANY($1::bigint[])`, [[online.orderId, cod.orderId]]);
  const released = await releaseExpiredOnlineHolds(new Date());
  assert.equal(released, 1);
  const onlineOrder = await orderOf(online.orderId);
  const codOrder = await orderOf(cod.orderId);
  assert.equal(onlineOrder.status, "Cancelled");
  assert.equal(onlineOrder.payment_status, "Failed");
  assert.equal(codOrder.status, "AwaitingConfirmation");
  assert.equal(codOrder.hold_kind, "cod");
  const onlineStock = await variantOf(ids.nethili250);
  const codStock = await variantOf(ids.nethili500);
  assert.equal(onlineStock.reserved, 0);
  assert.equal(codStock.reserved, 1);

  await forceReleaseHold(cod.orderId);
  const forced = await orderOf(cod.orderId);
  const forcedStock = await variantOf(ids.nethili500);
  assert.equal(forced.status, "Cancelled");
  assert.equal(forcedStock.reserved, 0);

  const first = await checkout(guest(ids, { phone: "9833333333", channel: "cod" }));
  await ownerConfirmCod(first.orderId);
  await markPacked(first.orderId);
  await markOutForDelivery(first.orderId);
  await markDelivered(first.orderId);
  const again = await checkout(guest(ids, { phone: "9833333333", channel: "cod" }));
  assert.equal(again.status, "Confirmed");
  assert.equal(again.holdUntil, null);
  const againStock = await variantOf(ids.nethili250);
  assert.ok(againStock.committed >= 1);

  return "online hold expired and released stock; COD awaiting confirmation stayed reserved after the same job; force-release cleared that COD hold; a phone with a delivered order confirmed COD immediately";
}
