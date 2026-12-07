import { withTx } from "./db";
import { transitionOrder } from "./transitions";

export async function releaseExpiredOnlineHolds(now = new Date()): Promise<number> {
  return withTx(async (client) => {
    const due = await client.query<{ id: number }>(
      `SELECT id
       FROM orders
       WHERE status = 'PendingPayment'
         AND hold_kind = 'online'
         AND hold_until <= $1
         AND needs_review = false
       ORDER BY id
       FOR UPDATE`,
      [now],
    );
    for (const order of due.rows) {
      await transitionOrder(client, {
        orderId: order.id,
        to: "Cancelled",
        actor: "system",
        reason: "online hold expired",
        disposition: "hold",
        now,
      });
    }
    return due.rows.length;
  });
}

export async function releaseExpiredCodHolds(now = new Date()): Promise<number> {
  return withTx(async (client) => {
    const due = await client.query<{ id: number }>(
      `SELECT id
       FROM orders
       WHERE status = 'AwaitingConfirmation' AND hold_kind = 'cod' AND hold_until <= $1
       ORDER BY id
       FOR UPDATE`,
      [now],
    );
    for (const order of due.rows) {
      await transitionOrder(client, {
        orderId: order.id,
        to: "Cancelled",
        actor: "system",
        reason: "COD confirmation window expired",
        disposition: "hold",
        now,
      });
    }
    return due.rows.length;
  });
}
