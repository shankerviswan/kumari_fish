import type pg from "pg";
import { getPool } from "./db.ts";

export async function screenText(key: string, locale: string, client: pg.Pool | pg.PoolClient = getPool()): Promise<string> {
  const result = await client.query<{ value: string }>(
    `SELECT value
     FROM ui_strings
     WHERE string_key = $1 AND locale IN ($2, 'en')
     ORDER BY CASE WHEN locale = $2 THEN 0 ELSE 1 END
     LIMIT 1`,
    [key, locale],
  );
  const row = result.rows[0];
  if (!row) throw new Error(`Missing screen text ${key}`);
  return row.value;
}

export async function productName(
  productId: number,
  locale: string,
  client: pg.Pool | pg.PoolClient = getPool(),
): Promise<string> {
  const result = await client.query<{ name: string; locale: string }>(
    `SELECT name, locale
     FROM product_translations
     WHERE product_id = $1 AND locale IN ($2, 'en')
     ORDER BY CASE WHEN locale = $2 THEN 0 ELSE 1 END
     LIMIT 1`,
    [productId, locale],
  );
  const row = result.rows[0];
  if (!row) throw new Error(`Missing product name ${productId}`);
  return row.name;
}
