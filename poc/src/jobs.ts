import { withTx } from "./db.ts";
import { applyInventory, lockVariants } from "./inventory.ts";

export async function releaseExpiredOnlineHolds(now = new Date()): Promise<number> {
  return withTx(async (client) => {
    const due = await client.query<{ id: number }>(
      `SELECT id
       FROM orders
       WHERE status = 'PendingPayment' AND hold_kind = 'online' AND hold_until <= $1
       ORDER BY id
       FOR UPDATE`,
      [now],
    );
    for (const order of due.rows) {
      const parts = await client.query<{ variant_id: number; quantity: number; order_line_id: number }>(
        `SELECT variant_id, quantity, order_line_id FROM order_line_components WHERE order_id = $1 ORDER BY variant_id`,
        [order.id],
      );
      await lockVariants(client, parts.rows.map((part) => part.variant_id));
      for (const part of parts.rows) {
        await applyInventory(client, {
          variantId: part.variant_id,
          type: "release",
          quantity: part.quantity,
          reason: "online hold expired",
          actor: "system",
          orderId: order.id,
          orderLineId: part.order_line_id,
        });
      }
      await client.query(
        `UPDATE orders
         SET status = 'Cancelled', payment_status = 'Failed', hold_kind = 'none', hold_until = NULL
         WHERE id = $1 AND payment_status <> 'Paid'`,
        [order.id],
      );
    }
    return due.rows.length;
  });
}
