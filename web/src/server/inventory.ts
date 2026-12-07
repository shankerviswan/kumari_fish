import type pg from "pg";
import { DomainError } from "./errors.ts";

export type MovementType =
  | "received"
  | "reserve"
  | "confirm"
  | "release"
  | "deliver"
  | "cancel_resaleable"
  | "damage_committed"
  | "damage_sellable";

export async function applyInventory(
  client: pg.PoolClient,
  input: {
    variantId: number;
    type: MovementType;
    quantity: number;
    reason: string;
    actor: string;
    orderId?: number | null;
    orderLineId?: number | null;
  },
): Promise<void> {
  try {
    await client.query("SELECT apply_inventory($1, $2, $3, $4, $5, $6, $7)", [
      input.variantId,
      input.type,
      input.quantity,
      input.reason,
      input.actor,
      input.orderId ?? null,
      input.orderLineId ?? null,
    ]);
  } catch (error) {
    if ((error as { code?: string }).code === "23514") {
      throw new DomainError("STOCK", "Not enough stock to complete that change.");
    }
    throw error;
  }
}

export async function lockVariants(client: pg.PoolClient, variantIds: number[]) {
  const unique = [...new Set(variantIds)].sort((a, b) => a - b);
  const result = await client.query<{
    id: number;
    on_hand: number;
    reserved: number;
    committed: number;
    size_label: string;
    name_en: string;
  }>(
    `SELECT v.id, v.on_hand, v.reserved, v.committed, v.size_label, t.name AS name_en
     FROM variants v
     JOIN product_translations t ON t.product_id = v.product_id AND t.locale = 'en'
     WHERE v.id = ANY($1::bigint[])
     ORDER BY v.id
     FOR UPDATE OF v`,
    [unique],
  );
  if (result.rows.length !== unique.length) {
    throw new DomainError("STOCK", "A selected item is no longer in the catalogue.");
  }
  return result.rows;
}

export function sellable(row: { on_hand: number; reserved: number; committed: number }): number {
  return row.on_hand - row.reserved - row.committed;
}

export async function writeAudit(
  client: pg.PoolClient,
  input: { entity: string; entityId: string | number; action: string; actor: string; details?: unknown },
): Promise<void> {
  await client.query(
    `INSERT INTO audit_log (entity, entity_id, action, actor, details) VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [input.entity, String(input.entityId), input.action, input.actor, JSON.stringify(input.details ?? {})],
  );
}
