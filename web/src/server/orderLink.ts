import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type pg from "pg";
import { DomainError } from "./errors.ts";

export function newOrderToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function saveOrderToken(
  client: pg.PoolClient,
  orderId: number,
  token: string,
  expiresAt: Date,
): Promise<void> {
  await client.query(
    `INSERT INTO order_tokens (order_id, token_hash, expires_at) VALUES ($1, $2, $3)`,
    [orderId, hashToken(token), expiresAt],
  );
}

export async function readOrderByToken(token: string, now = new Date()) {
  const { getPool } = await import("./db.ts");
  const result = await getPool().query<{
    order_id: number;
    status: string;
    payment_status: string;
    total_paise: number;
    expires_at: Date;
  }>(
    `SELECT t.order_id, t.expires_at, o.status, o.payment_status, o.total_paise
     FROM order_tokens t
     JOIN orders o ON o.id = t.order_id
     WHERE t.token_hash = $1`,
    [hashToken(token)],
  );
  const row = result.rows[0];
  if (!row) {
    throw new DomainError("LINK", "This order link is not valid.");
  }
  if (row.expires_at <= now) {
    throw new DomainError("LINK", "This order link has expired.");
  }
  return {
    orderId: row.order_id,
    status: row.status,
    paymentStatus: row.payment_status,
    totalPaise: row.total_paise,
    expiresAt: row.expires_at,
  };
}

export function tokensMatch(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
