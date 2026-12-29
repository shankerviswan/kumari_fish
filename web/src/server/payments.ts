import { getPool, withTx } from "./db";
import { DomainError } from "./errors";
import { writeAudit } from "./inventory";
import { paymentWindowFor, readOrderByToken } from "./orderLink";
import { assertWebhookSignature, createRazorpayOrder } from "./razorpay";
import { lockOrder, transitionOrder } from "./transitions";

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
    if (order.gateway_order_id) {
      throw new DomainError("PAYMENT", "This order already has a gateway order.");
    }
    await client.query(`UPDATE orders SET gateway_order_id = $2 WHERE id = $1`, [orderId, gatewayOrderId]);
    await client.query(
      `UPDATE payment_attempts SET gateway_order_id = $2 WHERE order_id = $1 AND gateway_order_id IS NULL`,
      [orderId, gatewayOrderId],
    );
  });
}

// The order and its stock hold are saved before Razorpay is called, so a failed start must undo them.
export async function startOnlinePayment(order: {
  orderId: number;
  totalPaise: number;
}): Promise<{ id: string; amount: number }> {
  try {
    const gatewayOrder = await createRazorpayOrder(order.totalPaise, `KF-${order.orderId}`);
    await attachGatewayOrder(order.orderId, gatewayOrder.id);
    return gatewayOrder;
  } catch (error) {
    console.error(`Payment could not be started for order ${order.orderId}.`, error);
    try {
      await withTx((client) => transitionOrder(client, {
        orderId: order.orderId,
        to: "Cancelled",
        actor: "system",
        reason: "payment could not be started",
        disposition: "hold",
      }));
    } catch (cancelError) {
      // The hold expiry job still releases the stock later.
      console.error(`Order ${order.orderId} could not be cancelled after the failed start.`, cancelError);
    }
    throw new DomainError(
      "PAYMENT_START",
      "Payment could not be started. You have not been charged. Please try again.",
    );
  }
}

export type PayableOrder = {
  orderId: string;
  amountPaise: number;
  name: string;
  phone: string;
};

// Reuses the gateway order made at checkout. A new one would orphan a payment made on the old one.
export async function readPayableOrder(token: string, now = new Date()): Promise<PayableOrder> {
  const { orderId } = await readOrderByToken(token, now);
  const result = await getPool().query<{
    status: string;
    payment_status: string;
    channel: string;
    hold_until: Date | null;
    gateway_order_id: string | null;
    total_paise: number;
    customer_name: string;
    phone: string;
  }>(
    `SELECT status, payment_status, channel, hold_until, gateway_order_id, total_paise, customer_name, phone
     FROM orders WHERE id = $1`,
    [orderId],
  );
  const order = result.rows[0];
  const paymentWindow = paymentWindowFor(order, now);
  if (paymentWindow === "ended") {
    throw new DomainError("HOLD", "The payment time for this order has ended. You can place a new order.");
  }
  if (paymentWindow !== "open" || !order.gateway_order_id) {
    if (order.payment_status === "Paid") throw new DomainError("PAYMENT", "This order is already paid.");
    if (order.status === "Cancelled") {
      throw new DomainError("PAYMENT", "This order was cancelled. You can place a new order.");
    }
    throw new DomainError("PAYMENT", "This order cannot be paid online.");
  }
  return {
    orderId: order.gateway_order_id,
    amountPaise: order.total_paise,
    name: order.customer_name,
    phone: order.phone,
  };
}

// Razorpay sends the event id in the x-razorpay-event-id header, not in the body.
export async function handleWebhook(
  rawBody: string,
  signature: string,
  eventId: string,
  secret: string,
  now = new Date(),
) {
  assertWebhookSignature(rawBody, signature, secret);
  const event = JSON.parse(rawBody) as {
    event: string;
    payload?: { payment?: { entity?: PaymentEntity } };
  };
  const payment = event.payload?.payment?.entity;
  if (!eventId) throw new DomainError("WEBHOOK", "Webhook event id header is missing.");
  if (!payment?.id) throw new DomainError("WEBHOOK", "Webhook payload is missing a payment.");

  return withTx(async (client) => {
    const inserted = await client.query(
      `INSERT INTO webhook_events (event_id, gateway_payment_id) VALUES ($1, $2)
       ON CONFLICT (event_id) DO NOTHING
       RETURNING event_id`,
      [eventId, payment.id],
    );
    if (inserted.rowCount === 0) return { duplicate: true as const, applied: false as const };

    const orderResult = await client.query<{ id: number }>(
      `SELECT id FROM orders WHERE gateway_order_id = $1`,
      [payment.order_id],
    );
    const orderId = orderResult.rows[0]?.id;
    // Another app can share the Razorpay account. Accept its events so Razorpay does not retry and disable this webhook.
    if (!orderId) return { duplicate: false as const, applied: false as const, ignored: "unknown_order" as const };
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
         VALUES ($1, $2, $3, $4, 'failed')
         ON CONFLICT (gateway_payment_id) DO NOTHING`,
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

    // Razorpay can capture a payment it first reported as failed, so the attempt may already have a row.
    await client.query(
      `INSERT INTO payment_attempts (order_id, gateway_order_id, gateway_payment_id, amount_paise, status)
       VALUES ($1, $2, $3, $4, 'paid')
       ON CONFLICT (gateway_payment_id) DO UPDATE
       SET status = 'paid', amount_paise = EXCLUDED.amount_paise`,
      [orderId, payment.order_id, payment.id, payment.amount],
    );

    const holdExpired = order.hold_kind === "online" && (!order.hold_until || order.hold_until <= now);
    if (order.status === "Cancelled" || holdExpired) {
      const reason = order.status === "Cancelled"
        ? "Payment captured after the order was cancelled."
        : "Payment captured after the hold expired.";
      await client.query(
        `UPDATE orders SET payment_status = 'Paid', needs_review = true, review_reason = $2 WHERE id = $1`,
        [orderId, reason],
      );
      await writeAudit(client, {
        entity: "payment",
        entityId: orderId,
        action: "late_capture",
        actor: "webhook",
        details: { paymentId: payment.id, reason },
      });
      if (order.status === "PendingPayment") {
        await transitionOrder(client, {
          orderId,
          to: "Cancelled",
          actor: "webhook",
          reason,
          disposition: "hold",
          now,
        });
      }
      return { duplicate: false as const, applied: true as const, outcome: "needs_review" as const };
    }

    await client.query(`UPDATE orders SET payment_status = 'Paid' WHERE id = $1`, [orderId]);
    await writeAudit(client, {
      entity: "payment",
      entityId: orderId,
      action: "captured",
      actor: "webhook",
      details: { paymentId: payment.id, amount: payment.amount },
    });
    await transitionOrder(client, {
      orderId,
      to: "Confirmed",
      actor: "webhook",
      reason: "payment captured",
      now,
    });
    return { duplicate: false as const, applied: true as const, outcome: "confirmed" as const };
  });
}

