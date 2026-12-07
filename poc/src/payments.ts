import type pg from "pg";
import { withTx } from "./db.ts";
import { DomainError } from "./errors.ts";
import { applyInventory, lockVariants } from "./inventory.ts";
import { assertWebhookSignature } from "./razorpay.ts";
import { lockOrder } from "./fulfilment.ts";

type PaymentEntity = {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string;
};

export async function attachGatewayOrder(orderId: number, gatewayOrderId: string): Promise<void> {
  await withTx(async (client) => {
    const order = await lockOrder(client, orderId);
    if (order.status !== "PendingPayment") {
      throw new DomainError("PAYMENT", "A gateway order can only be attached while payment is pending.");
    }
    await client.query(`UPDATE orders SET gateway_order_id = $2 WHERE id = $1`, [orderId, gatewayOrderId]);
    await client.query(
      `UPDATE payment_attempts SET gateway_order_id = $2 WHERE order_id = $1 AND gateway_order_id IS NULL`,
      [orderId, gatewayOrderId],
    );
  });
}

export async function retryOnlinePayment(orderId: number, now = new Date()): Promise<{ totalPaise: number }> {
  return withTx(async (client) => {
    const order = await lockOrder(client, orderId);
    if (order.status !== "PendingPayment") {
      throw new DomainError("PAYMENT", "This order is not waiting for payment.");
    }
    if (!order.hold_until || order.hold_until <= now) {
      throw new DomainError("HOLD", "The payment hold has expired.");
    }
    await client.query(
      `INSERT INTO payment_attempts (order_id, gateway_order_id, amount_paise, status)
       VALUES ($1, $2, $3, 'pending')`,
      [orderId, order.gateway_order_id, order.total_paise],
    );
    return { totalPaise: order.total_paise };
  });
}

export async function handleWebhook(rawBody: string, signature: string, secret: string, now = new Date()) {
  assertWebhookSignature(rawBody, signature, secret);
  const event = JSON.parse(rawBody) as {
    id: string;
    event: string;
    payload?: { payment?: { entity?: PaymentEntity } };
  };
  const payment = event.payload?.payment?.entity;
  if (!event.id || !payment?.id) throw new DomainError("WEBHOOK", "Webhook payload is missing a payment.");

  return withTx(async (client) => {
    const inserted = await client.query(
      `INSERT INTO webhook_events (event_id, gateway_payment_id) VALUES ($1, $2)
       ON CONFLICT (event_id) DO NOTHING
       RETURNING event_id`,
      [event.id, payment.id],
    );
    if (inserted.rowCount === 0) return { duplicate: true as const, applied: false as const };

    const orderResult = await client.query<{ id: number }>(
      `SELECT id FROM orders WHERE gateway_order_id = $1`,
      [payment.order_id],
    );
    const orderId = orderResult.rows[0]?.id;
    if (!orderId) throw new DomainError("WEBHOOK", "No order matches this gateway order.");
    const order = await lockOrder(client, orderId);

    const effect = await client.query(
      `INSERT INTO gateway_effects (gateway_payment_id, order_id, effect) VALUES ($1, $2, $3)
       ON CONFLICT (gateway_payment_id, effect) DO NOTHING
       RETURNING gateway_payment_id`,
      [payment.id, orderId, event.event],
    );
    if (effect.rowCount === 0) return { duplicate: false as const, applied: false as const };

    if (event.event === "payment.failed") {
      if (order.payment_status === "Paid" || order.status === "Confirmed" || order.status === "Packed" || order.status === "OutForDelivery" || order.status === "Delivered") {
        return { duplicate: false as const, applied: false as const, ignored: "paid" as const };
      }
      await client.query(
        `INSERT INTO payment_attempts (order_id, gateway_order_id, gateway_payment_id, amount_paise, status)
         VALUES ($1, $2, $3, $4, 'failed')`,
        [orderId, payment.order_id, payment.id, payment.amount],
      );
      return { duplicate: false as const, applied: true as const, outcome: "failed" as const };
    }

    if (event.event !== "payment.captured") {
      return { duplicate: false as const, applied: false as const };
    }

    if (payment.currency !== "INR" || payment.amount !== order.total_paise) {
      await client.query(
        `UPDATE orders SET needs_review = true, review_reason = 'Captured amount or currency did not match the frozen total.' WHERE id = $1`,
        [orderId],
      );
      return { duplicate: false as const, applied: false as const, outcome: "mismatch" as const };
    }

    const alreadyConfirmed = order.payment_status === "Paid" || order.status === "Confirmed";
    if (alreadyConfirmed) {
      await client.query(
        `INSERT INTO extra_captures (order_id, gateway_payment_id, amount_paise, needs_refund)
         VALUES ($1, $2, $3, true)`,
        [orderId, payment.id, payment.amount],
      );
      return { duplicate: false as const, applied: true as const, outcome: "extra_capture" as const };
    }

    await client.query(
      `INSERT INTO payment_attempts (order_id, gateway_order_id, gateway_payment_id, amount_paise, status)
       VALUES ($1, $2, $3, $4, 'paid')`,
      [orderId, payment.order_id, payment.id, payment.amount],
    );

    const holdExpired = order.hold_kind === "online" && (!order.hold_until || order.hold_until <= now);
    if (order.status === "Cancelled" || holdExpired) {
      if (order.status === "PendingPayment") {
        await releaseHold(client, orderId, "late capture released the hold");
        await client.query(
          `UPDATE orders
           SET status = 'Cancelled', payment_status = 'Paid', needs_review = true,
               review_reason = 'Payment captured after the hold expired.', hold_kind = 'none', hold_until = NULL
           WHERE id = $1`,
          [orderId],
        );
      } else {
        await client.query(
          `UPDATE orders
           SET payment_status = 'Paid', needs_review = true,
               review_reason = 'Payment captured after the order was cancelled.'
           WHERE id = $1`,
          [orderId],
        );
      }
      return { duplicate: false as const, applied: true as const, outcome: "needs_review" as const };
    }

    await confirmReservation(client, orderId);
    await client.query(
      `UPDATE orders
       SET status = 'Confirmed', payment_status = 'Paid', hold_kind = 'none', hold_until = NULL
       WHERE id = $1`,
      [orderId],
    );
    return { duplicate: false as const, applied: true as const, outcome: "confirmed" as const };
  });
}

async function confirmReservation(client: pg.PoolClient, orderId: number) {
  const parts = await componentRows(client, orderId);
  await lockVariants(client, parts.map((part) => part.variant_id));
  for (const part of parts) {
    await applyInventory(client, {
      variantId: part.variant_id,
      type: "confirm",
      quantity: part.quantity,
      reason: "payment captured",
      actor: "webhook",
      orderId,
      orderLineId: part.order_line_id,
    });
  }
}

async function releaseHold(client: pg.PoolClient, orderId: number, reason: string) {
  const parts = await componentRows(client, orderId);
  await lockVariants(client, parts.map((part) => part.variant_id));
  for (const part of parts) {
    await applyInventory(client, {
      variantId: part.variant_id,
      type: "release",
      quantity: part.quantity,
      reason,
      actor: "webhook",
      orderId,
      orderLineId: part.order_line_id,
    });
  }
}

async function componentRows(client: pg.PoolClient, orderId: number) {
  const result = await client.query<{ variant_id: number; quantity: number; order_line_id: number }>(
    `SELECT variant_id, quantity, order_line_id FROM order_line_components WHERE order_id = $1 ORDER BY variant_id`,
    [orderId],
  );
  return result.rows;
}
