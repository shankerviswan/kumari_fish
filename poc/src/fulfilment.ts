import type pg from "pg";
import { withTx } from "./db.ts";
import { DomainError } from "./errors.ts";
import { applyInventory, lockVariants } from "./inventory.ts";
import { countCouponUses } from "./checkout.ts";

type Component = { variant_id: number; quantity: number; order_line_id: number };

export async function ownerConfirmCod(orderId: number, actor = "owner"): Promise<void> {
  await withTx(async (client) => {
    const order = await lockOrder(client, orderId);
    if (order.status !== "AwaitingConfirmation" || order.channel !== "cod") {
      throw new DomainError("ORDER", "Only a COD order waiting for confirmation can be confirmed.");
    }
    await moveReservedToCommitted(client, orderId, "owner confirmed COD", actor);
    await client.query(`UPDATE orders SET status = 'Confirmed', hold_kind = 'none', hold_until = NULL WHERE id = $1`, [orderId]);
  });
}

export async function markPacked(orderId: number): Promise<void> {
  await transition(orderId, "Confirmed", "Packed");
}

export async function markOutForDelivery(orderId: number): Promise<void> {
  await withTx(async (client) => {
    const order = await lockOrder(client, orderId);
    if (order.status !== "Packed" && order.status !== "FailedDelivery") {
      throw new DomainError("ORDER", "Only a packed or failed delivery can go out for delivery.");
    }
    await client.query(`UPDATE orders SET status = 'OutForDelivery' WHERE id = $1`, [orderId]);
  });
}

export async function markDelivered(orderId: number, actor = "owner"): Promise<void> {
  await withTx(async (client) => {
    const order = await lockOrder(client, orderId);
    if (order.status !== "OutForDelivery") {
      throw new DomainError("ORDER", "Only an order out for delivery can be marked delivered.");
    }
    const parts = await components(client, orderId);
    await lockVariants(client, parts.map((part) => part.variant_id));
    for (const part of parts) {
      await applyInventory(client, {
        variantId: part.variant_id,
        type: "deliver",
        quantity: part.quantity,
        reason: "delivered",
        actor,
        orderId,
        orderLineId: part.order_line_id,
      });
    }
    const paymentStatus = order.channel === "cod" ? "Paid" : order.payment_status;
    await client.query(`UPDATE orders SET status = 'Delivered', payment_status = $2 WHERE id = $1`, [orderId, paymentStatus]);
  });
}

export async function markFailedDelivery(orderId: number): Promise<void> {
  await transition(orderId, "OutForDelivery", "FailedDelivery");
}

export async function cancelOrder(
  orderId: number,
  disposition: "resaleable" | "damaged" | "hold",
  actor = "owner",
): Promise<void> {
  await withTx(async (client) => {
    const order = await lockOrder(client, orderId);
    if (order.status === "Cancelled" || order.status === "Delivered") {
      throw new DomainError("ORDER", "This order can no longer be cancelled.");
    }
    const parts = await components(client, orderId);
    await lockVariants(client, parts.map((part) => part.variant_id));
    const holding = order.status === "PendingPayment" || order.status === "AwaitingConfirmation";
    if (holding) {
      if (disposition !== "hold") throw new DomainError("ORDER", "An open hold is released, not marked resaleable or damaged.");
      for (const part of parts) {
        await applyInventory(client, {
          variantId: part.variant_id,
          type: "release",
          quantity: part.quantity,
          reason: "hold released",
          actor,
          orderId,
          orderLineId: part.order_line_id,
        });
      }
    } else if (disposition === "resaleable") {
      for (const part of parts) {
        await applyInventory(client, {
          variantId: part.variant_id,
          type: "cancel_resaleable",
          quantity: part.quantity,
          reason: "cancelled, stock resaleable",
          actor,
          orderId,
          orderLineId: part.order_line_id,
        });
      }
    } else if (disposition === "damaged") {
      for (const part of parts) {
        await applyInventory(client, {
          variantId: part.variant_id,
          type: "damage_committed",
          quantity: part.quantity,
          reason: "cancelled, stock damaged",
          actor,
          orderId,
          orderLineId: part.order_line_id,
        });
      }
    } else {
      throw new DomainError("ORDER", "Confirmed stock needs a resaleable or damaged disposition.");
    }
    const paymentStatus = order.channel === "online" && order.payment_status === "Pending" ? "Failed" : order.payment_status;
    await client.query(
      `UPDATE orders SET status = 'Cancelled', payment_status = $2, hold_kind = 'none', hold_until = NULL WHERE id = $1`,
      [orderId, paymentStatus],
    );
  });
}

export async function forceReleaseHold(orderId: number, actor = "owner"): Promise<void> {
  await cancelOrder(orderId, "hold", actor);
}

export async function reconfirmLatePayment(orderId: number, actor = "owner"): Promise<void> {
  await withTx(async (client) => {
    const preview = await client.query<{ coupon_id: number | null; slot_id: number }>(
      `SELECT coupon_id, slot_id FROM orders WHERE id = $1`,
      [orderId],
    );
    if (!preview.rows[0]) throw new DomainError("ORDER", "Order not found.");
    if (preview.rows[0].coupon_id) {
      await client.query(`SELECT id FROM coupons WHERE id = $1 FOR UPDATE`, [preview.rows[0].coupon_id]);
    }
    const slot = await client.query<{ id: number; capacity: number; cutoff_at: Date }>(
      `SELECT id, capacity, cutoff_at FROM slots WHERE id = $1 FOR UPDATE`,
      [preview.rows[0].slot_id],
    );
    const order = await lockOrder(client, orderId);
    if (order.coupon_id !== preview.rows[0].coupon_id || order.slot_id !== preview.rows[0].slot_id) {
      throw new DomainError("ORDER", "Order terms changed; retry reconfirm.");
    }
    if (!(order.status === "Cancelled" && order.payment_status === "Paid" && order.needs_review)) {
      throw new DomainError("ORDER", "Only a paid order flagged for review can be reconfirmed.");
    }
    if (!slot.rows[0] || slot.rows[0].cutoff_at <= new Date()) {
      throw new DomainError("SLOT", "The original delivery slot can no longer be used.");
    }
    const slotCount = await client.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM orders WHERE slot_id = $1 AND status <> 'Cancelled'`,
      [order.slot_id],
    );
    if (Number(slotCount.rows[0].count) >= slot.rows[0].capacity) {
      throw new DomainError("SLOT", "The original delivery slot is full.");
    }
    if (order.coupon_id) {
      await client.query(`SELECT id FROM coupons WHERE id = $1 FOR UPDATE`, [order.coupon_id]);
      const uses = await countCouponUses(client, order.coupon_id);
      const coupon = await client.query<{ usage_limit: number }>(`SELECT usage_limit FROM coupons WHERE id = $1`, [order.coupon_id]);
      if (uses >= coupon.rows[0].usage_limit) {
        throw new DomainError("COUPON", "The original coupon has no uses left.");
      }
    }
    const parts = await components(client, orderId);
    const locked = await lockVariants(client, parts.map((part) => part.variant_id));
    const need = new Map<number, number>();
    for (const part of parts) need.set(part.variant_id, (need.get(part.variant_id) ?? 0) + part.quantity);
    for (const row of locked) {
      const available = row.on_hand - row.reserved - row.committed;
      if (available < (need.get(row.id) ?? 0)) {
        throw new DomainError("STOCK", "The original stock is no longer available.");
      }
    }
    for (const part of parts) {
      await applyInventory(client, {
        variantId: part.variant_id,
        type: "reserve",
        quantity: part.quantity,
        reason: "reconfirm late payment",
        actor,
        orderId,
        orderLineId: part.order_line_id,
      });
      await applyInventory(client, {
        variantId: part.variant_id,
        type: "confirm",
        quantity: part.quantity,
        reason: "reconfirm late payment",
        actor,
        orderId,
        orderLineId: part.order_line_id,
      });
    }
    await client.query(
      `UPDATE orders
       SET status = 'Confirmed', needs_review = false, review_reason = NULL, hold_kind = 'none', hold_until = NULL
       WHERE id = $1`,
      [orderId],
    );
  });
}

export async function confirmRefund(orderId: number): Promise<void> {
  await withTx(async (client) => {
    const order = await lockOrder(client, orderId);
    if (order.payment_status !== "Paid") {
      throw new DomainError("PAYMENT", "A refund is recorded only after payment was captured.");
    }
    await client.query(`UPDATE orders SET payment_status = 'Refunded' WHERE id = $1`, [orderId]);
  });
}

async function transition(orderId: number, from: string, to: string): Promise<void> {
  await withTx(async (client) => {
    const order = await lockOrder(client, orderId);
    if (order.status !== from) throw new DomainError("ORDER", `Expected ${from} before moving to ${to}.`);
    await client.query(`UPDATE orders SET status = $2 WHERE id = $1`, [orderId, to]);
  });
}

async function moveReservedToCommitted(client: pg.PoolClient, orderId: number, reason: string, actor: string) {
  const parts = await components(client, orderId);
  await lockVariants(client, parts.map((part) => part.variant_id));
  for (const part of parts) {
    await applyInventory(client, {
      variantId: part.variant_id,
      type: "confirm",
      quantity: part.quantity,
      reason,
      actor,
      orderId,
      orderLineId: part.order_line_id,
    });
  }
}

async function components(client: pg.PoolClient, orderId: number): Promise<Component[]> {
  const result = await client.query<Component>(
    `SELECT variant_id, quantity, order_line_id
     FROM order_line_components
     WHERE order_id = $1
     ORDER BY variant_id, id`,
    [orderId],
  );
  return result.rows;
}

export async function lockOrder(client: pg.PoolClient, orderId: number) {
  const result = await client.query<{
    id: number;
    status: string;
    payment_status: string;
    channel: string;
    slot_id: number;
    coupon_id: number | null;
    total_paise: number;
    needs_review: boolean;
    hold_kind: string;
    hold_until: Date | null;
    gateway_order_id: string | null;
  }>(`SELECT * FROM orders WHERE id = $1 FOR UPDATE`, [orderId]);
  const order = result.rows[0];
  if (!order) throw new DomainError("ORDER", "Order not found.");
  return order;
}
