import type pg from "pg";
import { DomainError } from "./errors";
import { applyInventory, lockVariants, writeAudit } from "./inventory";

const orderEdges: Record<string, string[]> = {
  PendingPayment: ["Confirmed", "Cancelled"],
  AwaitingConfirmation: ["Confirmed", "Cancelled"],
  Confirmed: ["Packed", "Cancelled"],
  Packed: ["OutForDelivery", "Cancelled"],
  OutForDelivery: ["Delivered", "FailedDelivery"],
  FailedDelivery: ["OutForDelivery", "Cancelled"],
  Delivered: [],
  Cancelled: ["Confirmed"],
};

export function canTransition(from: string, to: string, needsReview = false): boolean {
  if (from === "Cancelled" && to === "Confirmed") return needsReview;
  return (orderEdges[from] ?? []).includes(to);
}

type OrderRow = {
  id: number;
  status: string;
  payment_status: string;
  channel: string;
  needs_review: boolean;
  slot_id: number | null;
  coupon_id: number | null;
  total_paise: number;
  hold_kind: string;
  hold_until: Date | null;
  gateway_order_id: string | null;
};

export async function lockOrder(client: pg.PoolClient, orderId: number): Promise<OrderRow> {
  const result = await client.query<OrderRow>("SELECT * FROM orders WHERE id = $1 FOR UPDATE", [orderId]);
  const order = result.rows[0];
  if (!order) throw new DomainError("ORDER", "Order not found.");
  return order;
}

export async function transitionOrder(
  client: pg.PoolClient,
  input: {
    orderId: number;
    to: string;
    actor: string;
    reason: string;
    disposition?: "resaleable" | "damaged" | "hold";
    now?: Date;
  },
): Promise<void> {
  const now = input.now ?? new Date();
  const order = await lockOrder(client, input.orderId);
  if (!canTransition(order.status, input.to, order.needs_review)) {
    throw new DomainError("TRANSITION", `Cannot move an order from ${order.status} to ${input.to}.`);
  }
  if (input.to === "Cancelled") {
    await releaseForCancel(client, order, input.disposition, input.actor);
  }
  if (input.to === "Confirmed" && order.channel === "online" && order.payment_status !== "Paid") {
    throw new DomainError("PAYMENT", "An online order is confirmed only after a verified capture.");
  }
  if (input.to === "Confirmed" && order.status === "AwaitingConfirmation") {
    if (order.hold_until && order.hold_until <= now) {
      throw new DomainError("HOLD", "The confirmation window has closed.");
    }
    await moveComponents(client, order.id, "confirm", "order confirmed", input.actor);
  }
  if (input.to === "Confirmed" && order.status === "PendingPayment") {
    await moveComponents(client, order.id, "confirm", "order confirmed", input.actor);
  }
  if (input.to === "Confirmed" && order.status === "Cancelled") {
    await reacquireForReconfirm(client, order, input.actor, now);
  }
  if (input.to === "Delivered") {
    await moveComponents(client, order.id, "deliver", "delivered", input.actor);
    await refreshDeliveredLink(client, order.id, now);
  }
  const paymentStatus =
    input.to === "Cancelled" && order.needs_review
      ? order.payment_status
      : input.to === "Cancelled" && order.channel === "online" && order.payment_status === "Pending"
        ? "Failed"
        : input.to === "Delivered" && order.channel === "cod"
          ? "Paid"
          : order.payment_status;
  await client.query(
    `UPDATE orders
     SET status = $2, payment_status = $3,
         hold_kind = CASE WHEN $2 IN ('Confirmed', 'Cancelled', 'Delivered') THEN 'none' ELSE hold_kind END,
         hold_until = CASE WHEN $2 IN ('Confirmed', 'Cancelled', 'Delivered') THEN NULL ELSE hold_until END,
         needs_review = CASE WHEN $2 = 'Confirmed' THEN false ELSE needs_review END
     WHERE id = $1`,
    [order.id, input.to, paymentStatus],
  );
  await client.query(
    `INSERT INTO order_status_events (order_id, from_status, to_status, actor, reason)
     VALUES ($1, $2, $3, $4, $5)`,
    [order.id, order.status, input.to, input.actor, input.reason],
  );
  await writeAudit(client, {
    entity: "order",
    entityId: order.id,
    action: "status",
    actor: input.actor,
    details: { from: order.status, to: input.to, reason: input.reason },
  });
}

async function releaseForCancel(
  client: pg.PoolClient,
  order: OrderRow,
  disposition: "resaleable" | "damaged" | "hold" | undefined,
  actor: string,
) {
  const holding = order.status === "PendingPayment" || order.status === "AwaitingConfirmation";
  if (holding) {
    if (disposition && disposition !== "hold") {
      throw new DomainError("ORDER", "An open hold is released, not marked resaleable or damaged.");
    }
    await moveComponents(client, order.id, "release", "hold released", actor);
    return;
  }
  if (disposition === "resaleable") {
    await moveComponents(client, order.id, "cancel_resaleable", "cancelled, stock resaleable", actor);
    return;
  }
  if (disposition === "damaged") {
    await moveComponents(client, order.id, "damage_committed", "cancelled, stock damaged", actor);
    return;
  }
  throw new DomainError("ORDER", "Confirmed stock needs a resaleable or damaged disposition.");
}

async function reacquireForReconfirm(client: pg.PoolClient, order: OrderRow, actor: string, now: Date) {
  if (order.coupon_id) {
    const coupon = await client.query<{ active: boolean; expires_at: Date | null; usage_limit: number }>(
      `SELECT active, expires_at, usage_limit FROM coupons WHERE id = $1 FOR UPDATE`,
      [order.coupon_id],
    );
    const row = coupon.rows[0];
    if (!row?.active) throw new DomainError("COUPON", "This coupon is not valid.");
    if (row.expires_at && row.expires_at <= now) throw new DomainError("COUPON", "This coupon has expired.");
    const uses = await client.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM orders WHERE coupon_id = $1 AND status <> 'Cancelled'`,
      [order.coupon_id],
    );
    if (Number(uses.rows[0].count) >= row.usage_limit) {
      throw new DomainError("COUPON", "This coupon has reached its use limit.");
    }
  }

  if (order.slot_id !== null) {
    const slot = await client.query<{ capacity: number; cutoff_at: Date }>(
      `SELECT capacity, cutoff_at FROM slots WHERE id = $1 FOR UPDATE`,
      [order.slot_id],
    );
    const slotRow = slot.rows[0];
    if (!slotRow) throw new DomainError("SLOT", "Choose a delivery slot.");
    if (slotRow.cutoff_at <= now) throw new DomainError("SLOT", "This delivery slot is past its cut-off.");
    const active = await client.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM orders WHERE slot_id = $1 AND status <> 'Cancelled'`,
      [order.slot_id],
    );
    if (Number(active.rows[0].count) >= slotRow.capacity) {
      throw new DomainError("SLOT", "This delivery slot is full.");
    }
  }

  await moveComponents(client, order.id, "reserve", "reconfirm reservation", actor);
  await moveComponents(client, order.id, "confirm", "reconfirm after review", actor);
}

async function moveComponents(
  client: pg.PoolClient,
  orderId: number,
  type: "reserve" | "confirm" | "release" | "deliver" | "cancel_resaleable" | "damage_committed",
  reason: string,
  actor: string,
) {
  const parts = await client.query<{ variant_id: number; quantity: number; order_line_id: number }>(
    `SELECT variant_id, quantity, order_line_id FROM order_line_components WHERE order_id = $1 ORDER BY variant_id, id`,
    [orderId],
  );
  await lockVariants(client, parts.rows.map((part) => part.variant_id));
  for (const part of parts.rows) {
    await applyInventory(client, {
      variantId: part.variant_id,
      type,
      quantity: part.quantity,
      reason,
      actor,
      orderId,
      orderLineId: part.order_line_id,
    });
  }
}

async function refreshDeliveredLink(client: pg.PoolClient, orderId: number, now: Date) {
  const settings = await client.query<{ order_link_days_after_delivery: number }>(
    "SELECT order_link_days_after_delivery FROM settings WHERE id = 1",
  );
  const days = settings.rows[0]?.order_link_days_after_delivery ?? 7;
  const expiresAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  await client.query("UPDATE order_tokens SET expires_at = $2 WHERE order_id = $1", [orderId, expiresAt]);
}

export async function recordInitialStatus(
  client: pg.PoolClient,
  input: { orderId: number; status: string; actor: string; reason: string },
): Promise<void> {
  await client.query(
    `INSERT INTO order_status_events (order_id, from_status, to_status, actor, reason)
     VALUES ($1, NULL, $2, $3, $4)`,
    [input.orderId, input.status, input.actor, input.reason],
  );
  await writeAudit(client, {
    entity: "order",
    entityId: input.orderId,
    action: "created",
    actor: input.actor,
    details: { status: input.status, reason: input.reason },
  });
}
