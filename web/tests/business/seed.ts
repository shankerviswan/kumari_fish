import { getPool } from "../../src/server/db.ts";
import { resetBusinessDatabase } from "../../src/server/reset.ts";

export type SampleIds = {
  nethili: number;
  vanjaram: number;
  nethili250: number;
  nethili500: number;
  vanjaram250: number;
  coastalBox: number;
  slot: number;
  zoneA: number;
};

export async function resetAndSeed(): Promise<SampleIds> {
  await resetBusinessDatabase();
  const pool = getPool();
  const nethili = await one(`INSERT INTO products (slug) VALUES ('nethili-karuvadu') RETURNING id`);
  const vanjaram = await one(`INSERT INTO products (slug) VALUES ('vanjaram-oorugai') RETURNING id`);
  await pool.query(
    `INSERT INTO product_translations (product_id, locale, name) VALUES
      ($1, 'en', 'Nethili Karuvadu'),
      ($1, 'ta', 'நெத்திலி கருவாடு'),
      ($2, 'en', 'Vanjaram Oorugai')`,
    [nethili, vanjaram],
  );
  const nethili250 = await one(
    `INSERT INTO variants (product_id, size_label, price_paise, tax_rate_bps) VALUES ($1, '250g', 18000, 500) RETURNING id`,
    [nethili],
  );
  const nethili500 = await one(
    `INSERT INTO variants (product_id, size_label, price_paise, tax_rate_bps) VALUES ($1, '500g', 32000, 500) RETURNING id`,
    [nethili],
  );
  const vanjaram250 = await one(
    `INSERT INTO variants (product_id, size_label, price_paise, tax_rate_bps) VALUES ($1, '250g', 22000, 1200) RETURNING id`,
    [vanjaram],
  );
  await pool.query(`SELECT apply_inventory($1, 'received', 20, 'opening stock', 'owner', NULL, NULL)`, [nethili250]);
  await pool.query(`SELECT apply_inventory($1, 'received', 12, 'opening stock', 'owner', NULL, NULL)`, [nethili500]);
  await pool.query(`SELECT apply_inventory($1, 'received', 8, 'opening stock', 'owner', NULL, NULL)`, [vanjaram250]);
  const coastalBox = await one(
    `INSERT INTO combos (slug, price_paise, tax_rate_bps) VALUES ('coastal-box', 35000, 500) RETURNING id`,
  );
  await pool.query(
    `INSERT INTO combo_translations (combo_id, locale, name) VALUES ($1, 'en', 'Coastal box')`,
    [coastalBox],
  );
  await pool.query(
    `INSERT INTO combo_components (combo_id, variant_id, quantity) VALUES ($1, $2, 1), ($1, $3, 1)`,
    [coastalBox, nethili250, vanjaram250],
  );
  const zoneA = await one(
    `INSERT INTO zones (name, charge_paise, free_above_paise) VALUES ('Zone A', 3000, 50000) RETURNING id`,
  );
  await pool.query(
    `INSERT INTO localities (zone_id, locality, pin) VALUES ($1, 'Nagercoil', '629001')`,
    [zoneA],
  );
  const slot = await one(
    `INSERT INTO slots (name, capacity, cutoff_at) VALUES ('Evening run', 40, now() + interval '2 days') RETURNING id`,
  );
  await pool.query(
    `INSERT INTO coupons (code, discount_type, discount_value, min_eligible_paise, usage_limit)
     VALUES ('WELCOME10', 'percent', 10, 10000, 100)`,
  );
  await pool.query(
    `INSERT INTO ui_strings (string_key, locale, value) VALUES
      ('checkout.title', 'en', 'Checkout'),
      ('checkout.title', 'ta', 'செக்அவுட்')`,
  );
  return { nethili, vanjaram, nethili250, nethili500, vanjaram250, coastalBox, slot, zoneA };
}

async function one(sql: string, params: unknown[] = []): Promise<number> {
  const result = await getPool().query<{ id: number }>(sql, params);
  return result.rows[0].id;
}
