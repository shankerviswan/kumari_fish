import pg from "pg";
import { connectionString } from "./db";
import { assertSafeResetTarget } from "./guard";
import { applyAppMigrations } from "./migrate";

const businessTables = [
  "extra_captures",
  "gateway_effects",
  "webhook_events",
  "payment_attempts",
  "inventory_movements",
  "order_line_components",
  "order_lines",
  "order_tokens",
  "order_status_events",
  "audit_log",
  "orders",
  "combo_components",
  "combo_translations",
  "combos",
  "variants",
  "product_translations",
  "products",
  "localities",
  "zones",
  "slots",
  "coupons",
  "ui_strings",
  "settings",
  "app_migrations",
];

export async function resetBusinessDatabase(target = connectionString()): Promise<void> {
  assertSafeResetTarget(target);
  const client = new pg.Client({ connectionString: target });
  await client.connect();
  try {
    await client.query(`DROP TABLE IF EXISTS ${businessTables.join(", ")} CASCADE`);
    await client.query("DROP FUNCTION IF EXISTS apply_inventory(bigint, text, bigint, text, text, bigint, bigint)");
  } finally {
    await client.end();
  }
  await applyAppMigrations(target);
}
