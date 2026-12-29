import { withTx } from "./db";
import { transitionOrder } from "./transitions";

// Only online holds expire. A waiting COD order stays open until staff confirm or cancel it.
export async function releaseExpiredOnlineHolds(now = new Date()): Promise<number> {
  return withTx(async (client) => {
    const due = await client.query<{ id: number }>(
      `SELECT id
       FROM orders
       WHERE status = 'PendingPayment'
         AND hold_kind = 'online'
         AND hold_until <= $1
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
