import assert from "node:assert/strict";
import { pool } from "../src/db.ts";
import { checkout } from "../src/checkout.ts";
import { cancelOrder } from "../src/fulfilment.ts";
import type { SampleIds } from "../src/seed.ts";
import { expectCode, guest, variantOf } from "./helpers.ts";

export async function runCheck10(ids: SampleIds): Promise<string> {
  const slot = await pool.query<{ id: number }>(
    `INSERT INTO slots (name, capacity, cutoff_at) VALUES ('Race slot', 5, now() + interval '1 day') RETURNING id`,
  );
  const slotId = slot.rows[0].id;
  const attempts = await Promise.allSettled(
    Array.from({ length: 50 }, (_, index) => checkout(guest(ids, { phone: `950000${index.toString().padStart(4, "0")}`, slotId }))),
  );
  const wins = attempts.filter((result) => result.status === "fulfilled");
  assert.equal(wins.length, 5);
  const active = await pool.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM orders WHERE slot_id = $1 AND status <> 'Cancelled'`,
    [slotId],
  );
  assert.equal(Number(active.rows[0].count), 5);
  assert.equal((await variantOf(ids.nethili250)).reserved, 5);

  await pool.query(`UPDATE coupons SET usage_limit = 3 WHERE id = $1`, [ids.welcome]);
  const roomy = await pool.query<{ id: number }>(
    `INSERT INTO slots (name, capacity, cutoff_at) VALUES ('Coupon slot', 100, now() + interval '1 day') RETURNING id`,
  );
  const couponAttempts = await Promise.allSettled(
    Array.from({ length: 50 }, (_, index) =>
      checkout(guest(ids, {
        phone: `940000${index.toString().padStart(4, "0")}`,
        slotId: roomy.rows[0].id,
        couponCode: "WELCOME10",
        lines: [{ kind: "variant", variantId: ids.nethili500, quantity: 1 }],
      })),
    ),
  );
  assert.equal(couponAttempts.filter((result) => result.status === "fulfilled").length, 3);
  const couponUses = await pool.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM orders WHERE coupon_id = $1 AND status <> 'Cancelled'`,
    [ids.welcome],
  );
  assert.equal(Number(couponUses.rows[0].count), 3);

  const tight = await pool.query<{ id: number }>(
    `INSERT INTO slots (name, capacity, cutoff_at) VALUES ('Tight slot', 1, now() + interval '1 day') RETURNING id`,
  );
  const kept = await checkout(guest(ids, { phone: "9399990001", slotId: tight.rows[0].id }));
  await expectCode(() => checkout(guest(ids, { phone: "9399990002", slotId: tight.rows[0].id })), "SLOT");
  await cancelOrder(kept.orderId, "hold");
  const afterCancel = await checkout(guest(ids, { phone: "9399990003", slotId: tight.rows[0].id }));
  assert.equal(afterCancel.status, "PendingPayment");

  await pool.query(`UPDATE coupons SET usage_limit = 1 WHERE code = 'WELCOME10'`);
  await pool.query(`UPDATE orders SET status = 'Cancelled' WHERE coupon_id = $1`, [ids.welcome]);
  const couponSlot = await pool.query<{ id: number }>(
    `INSERT INTO slots (name, capacity, cutoff_at) VALUES ('Coupon cancel', 10, now() + interval '1 day') RETURNING id`,
  );
  const used = await checkout(guest(ids, { phone: "9388880001", slotId: couponSlot.rows[0].id, couponCode: "WELCOME10" }));
  await expectCode(
    () => checkout(guest(ids, { phone: "9388880002", slotId: couponSlot.rows[0].id, couponCode: "WELCOME10" })),
    "COUPON",
  );
  await cancelOrder(used.orderId, "hold");
  const reused = await checkout(guest(ids, { phone: "9388880003", slotId: couponSlot.rows[0].id, couponCode: "WELCOME10" }));
  assert.ok(reused.discountPaise > 0);

  return "50 concurrent orders stopped at slot capacity 5 and coupon limit 3; cancelling an order freed both limits";
}
