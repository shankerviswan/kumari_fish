import assert from "node:assert/strict";
import { pool } from "../src/db.ts";
import { DomainError } from "../src/errors.ts";
import type { SampleIds } from "../src/seed.ts";
import type { CheckoutInput } from "../src/checkout.ts";

export function guest(ids: SampleIds, over: Partial<CheckoutInput> = {}): CheckoutInput {
  return {
    lines: [{ kind: "variant", variantId: ids.nethili250, quantity: 1 }],
    phone: "9876543210",
    customerName: "Guest",
    locality: "Nagercoil",
    pin: "629001",
    slotId: ids.slot,
    channel: "online",
    clientTotalPaise: 1,
    ...over,
  };
}

export async function variantOf(id: number) {
  const result = await pool.query<{ on_hand: number; reserved: number; committed: number }>(
    `SELECT on_hand, reserved, committed FROM variants WHERE id = $1`,
    [id],
  );
  return result.rows[0];
}

export async function orderOf(id: number) {
  const result = await pool.query<{
    status: string;
    payment_status: string;
    total_paise: number;
    items_paise: number;
    discount_paise: number;
    delivery_paise: number;
    tax_paise: number;
    needs_review: boolean;
    hold_kind: string;
    review_reason: string | null;
  }>(
    `SELECT status, payment_status, total_paise, items_paise, discount_paise, delivery_paise, tax_paise, needs_review, hold_kind, review_reason
     FROM orders WHERE id = $1`,
    [id],
  );
  return result.rows[0];
}

export async function movementDelta(variantId: number) {
  const result = await pool.query<{ on_hand: number; reserved: number; committed: number; count: number }>(
    `SELECT COALESCE(SUM(on_hand_delta), 0) AS on_hand,
            COALESCE(SUM(reserved_delta), 0) AS reserved,
            COALESCE(SUM(committed_delta), 0) AS committed,
            count(*)::int AS count
     FROM inventory_movements
     WHERE variant_id = $1`,
    [variantId],
  );
  const row = result.rows[0];
  return {
    on_hand: Number(row.on_hand),
    reserved: Number(row.reserved),
    committed: Number(row.committed),
    count: Number(row.count),
  };
}

export function assertStockMatchesMovements(stock: { on_hand: number; reserved: number; committed: number }, delta: { on_hand: number; reserved: number; committed: number }) {
  assert.deepEqual(
    { on_hand: stock.on_hand, reserved: stock.reserved, committed: stock.committed },
    { on_hand: delta.on_hand, reserved: delta.reserved, committed: delta.committed },
  );
}

export function errorCode(error: unknown): string {
  assert.ok(error instanceof DomainError, error instanceof Error ? error.message : "unknown error");
  return error.code;
}

export async function expectCode(fn: () => Promise<unknown>, code: string) {
  try {
    await fn();
  } catch (error) {
    assert.equal(errorCode(error), code);
    return;
  }
  assert.fail(`expected ${code}`);
}
