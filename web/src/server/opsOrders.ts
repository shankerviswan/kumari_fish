import { withTx } from "./db";
import { DomainError } from "./errors";
import { writeAudit } from "./inventory";
import { releaseExpiredCodHolds, releaseExpiredOnlineHolds } from "./jobs";
import { hashToken, newOrderToken } from "./orderLink";
import { lockOrder } from "./transitions";

export async function resolveOrderReview(input: {
  orderId: number;
  actor: string;
  markRefunded?: boolean;
  note?: string;
}): Promise<{
  orderId: number;
  paymentStatus: string;
  needsReview: boolean;
  extraCapturesCleared: number;
}> {
  const note = input.note?.trim() ?? "";
  const markRefunded = Boolean(input.markRefunded);

  return withTx(async (client) => {
    const order = await lockOrder(client, input.orderId);

    const extraResult = await client.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count
       FROM extra_captures
       WHERE order_id = $1 AND needs_refund = true`,
      [order.id],
    );
    const unrefundedExtras = Number(extraResult.rows[0]?.count ?? 0);

    const canMarkCancelledRefund =
      markRefunded && order.status === "Cancelled" && order.payment_status === "Paid";

    if (!order.needs_review && unrefundedExtras === 0 && !canMarkCancelledRefund) {
      throw new DomainError(
        "ORDER",
        "This order does not have an open review or pending refund.",
      );
    }

    // Only flip the order's own payment_status to Refunded when the order itself is Cancelled
    // and was Paid. For an active/delivered order with an extra duplicate capture, the primary
    // payment stays Paid and only the extra_captures rows are marked refunded.
    const nextPaymentStatus =
      markRefunded && order.status === "Cancelled" && order.payment_status === "Paid"
        ? "Refunded"
        : order.payment_status;

    await client.query(
      `UPDATE orders
       SET payment_status = $2,
           needs_review = false,
           review_reason = NULL
       WHERE id = $1`,
      [order.id, nextPaymentStatus],
    );

    let extraCapturesCleared = 0;
    if (unrefundedExtras > 0 && (markRefunded || !order.needs_review)) {
      const updated = await client.query(
        `UPDATE extra_captures
         SET needs_refund = false
         WHERE order_id = $1 AND needs_refund = true`,
        [order.id],
      );
      extraCapturesCleared = updated.rowCount ?? 0;
    }

    await writeAudit(client, {
      entity: "order",
      entityId: order.id,
      action: markRefunded ? "refund_resolved" : "review_resolved",
      actor: input.actor,
      details: {
        note: note || null,
        markRefunded,
        previousPaymentStatus: order.payment_status,
        nextPaymentStatus,
        previousNeedsReview: order.needs_review,
        extraCapturesCleared,
      },
    });

    return {
      orderId: order.id,
      paymentStatus: nextPaymentStatus,
      needsReview: false,
      extraCapturesCleared,
    };
  });
}

export async function reissueOrderLink(input: {
  orderId: number;
  actor: string;
  now?: Date;
}): Promise<{
  orderId: number;
  token: string;
  path: string;
  expiresAt: string;
}> {
  const now = input.now ?? new Date();

  return withTx(async (client) => {
    const order = await lockOrder(client, input.orderId);
    const settingsResult = await client.query<{
      open_order_link_days: number;
      order_link_days_after_delivery: number;
    }>(
      `SELECT open_order_link_days, order_link_days_after_delivery
       FROM settings
       WHERE id = 1`,
    );
    const settings = settingsResult.rows[0];
    const days =
      order.status === "Delivered"
        ? (settings?.order_link_days_after_delivery ?? 7)
        : (settings?.open_order_link_days ?? 30);

    const expiresAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
    const token = newOrderToken();
    const tokenHash = hashToken(token);

    await client.query(
      `INSERT INTO order_tokens (order_id, token_hash, expires_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (order_id) DO UPDATE
       SET token_hash = EXCLUDED.token_hash,
           expires_at = EXCLUDED.expires_at`,
      [order.id, tokenHash, expiresAt],
    );

    await writeAudit(client, {
      entity: "order",
      entityId: order.id,
      action: "reissue_link",
      actor: input.actor,
      details: {
        expiresAt: expiresAt.toISOString(),
      },
    });

    return {
      orderId: order.id,
      token,
      path: `/en/orders/${token}`,
      expiresAt: expiresAt.toISOString(),
    };
  });
}

export async function updateOrderTracking(input: {
  orderId: number;
  actor: string;
  trackingPartner?: string | null;
  trackingNumber?: string | null;
}): Promise<{
  orderId: number;
  trackingPartner: string | null;
  trackingNumber: string | null;
}> {
  const trackingPartner = input.trackingPartner?.trim() || null;
  const trackingNumber = input.trackingNumber?.trim() || null;

  return withTx(async (client) => {
    const order = await lockOrder(client, input.orderId);

    await client.query(
      `UPDATE orders
       SET tracking_partner = $2,
           tracking_number = $3
       WHERE id = $1`,
      [order.id, trackingPartner, trackingNumber],
    );

    await writeAudit(client, {
      entity: "order",
      entityId: order.id,
      action: "tracking_updated",
      actor: input.actor,
      details: {
        trackingPartner,
        trackingNumber,
      },
    });

    return {
      orderId: order.id,
      trackingPartner,
      trackingNumber,
    };
  });
}

export async function releaseAllExpiredHolds(now = new Date()): Promise<{
  onlineReleased: number;
  codReleased: number;
  totalReleased: number;
}> {
  const onlineReleased = await releaseExpiredOnlineHolds(now);
  const codReleased = await releaseExpiredCodHolds(now);
  return {
    onlineReleased,
    codReleased,
    totalReleased: onlineReleased + codReleased,
  };
}
