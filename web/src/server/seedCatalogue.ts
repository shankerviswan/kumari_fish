import { connectionString, databaseName, getPool, closePool } from "./db";
import { applyAppMigrations } from "./migrate";
import type { StoreTextKey } from "./storeText";

const protectedNames = new Set(["kumari_poc"]);

export async function seedCatalogue(target = connectionString()): Promise<void> {
  const name = databaseName(target);
  if (protectedNames.has(name)) {
    throw new Error(`Refusing to seed the protected database ${name}.`);
  }
  if (name !== "kumari" && name !== "kumari_test") {
    throw new Error(`Catalogue seed is only allowed against kumari or kumari_test (got ${name}).`);
  }
  await applyAppMigrations(target);
  const pool = getPool();
  await pool.query("BEGIN");
  try {
    await pool.query(
      `UPDATE settings SET
         brand_name = 'Kumari Fish Market',
         address = 'Sample address, Nagercoil',
         phone_display = '90000 00000',
         whatsapp_e164 = '919000000000',
         order_hours = 'Sample hours: 8am to 6pm',
         fssai = 'Sample FSSAI number'
       WHERE id = 1`,
    );
    const nethili = await id(
      `INSERT INTO products (slug, category_slug, image_path)
       VALUES ('nethili-karuvadu', 'karuvadu', '/catalogue/nethili-karuvadu.jpg')
       ON CONFLICT (slug) DO UPDATE SET category_slug = EXCLUDED.category_slug, image_path = EXCLUDED.image_path
       RETURNING id`,
    );
    const vanjaram = await id(
      `INSERT INTO products (slug, category_slug, image_path)
       VALUES ('vanjaram-oorugai', 'oorugai', '/catalogue/vanjaram-oorugai.jpg')
       ON CONFLICT (slug) DO UPDATE SET category_slug = EXCLUDED.category_slug, image_path = EXCLUDED.image_path
       RETURNING id`,
    );
    await text(nethili, "en", {
      name: "Nethili Karuvadu",
      summary: "Sun-dried anchovy from the sample catalogue.",
      label: "Sun-dried",
      ingredients: "Anchovy, salt.",
      saltNote: "Sample salt level: medium.",
      shelfLife: "Sample: keep sealed, use within a few weeks of opening.",
      howToPrepare: "Rinse, then fry or crumble over rice. Sample method.",
      packing: "Sample: packed in a sealed pouch.",
    });
    await text(nethili, "ta", {
      name: "நெத்திலி கருவாடு",
      summary: "மாதிரி பட்டியலில் உள்ள வெயிலில் காயவைத்த நெத்திலி. வரைவு தமிழ்.",
      label: "வெயிலில் காயவைத்தது",
      ingredients: "நெத்திலி, உப்பு. வரைவு தமிழ்.",
      saltNote: "மாதிரி உப்பு அளவு: நடுத்தரம். வரைவு தமிழ்.",
      shelfLife: "மாதிரி: மூடி வைத்து சில வாரங்களுக்குள் பயன்படுத்தவும். வரைவு தமிழ்.",
      howToPrepare: "கழுவி வறுக்கவும் அல்லது சோற்றில் தூவவும். வரைவு தமிழ்.",
      packing: "மாதிரி: மூடிய பையில் அடைக்கப்படுகிறது. வரைவு தமிழ்.",
    });
    await text(vanjaram, "en", {
      name: "Vanjaram Oorugai",
      summary: "Seer fish pickle from the sample catalogue.",
      label: "Pickle",
      ingredients: "Seer fish, salt, chilli, oil.",
      saltNote: "Sample salt level: high.",
      shelfLife: "Sample: refrigerate after opening.",
      howToPrepare: "Serve with rice. Sample method.",
      packing: "Sample: packed in a jar.",
    });

    const n250 = await variant(nethili, "250g", 18000, 500, 20);
    await variant(nethili, "500g", 32000, 500, 12);
    const v250 = await variant(vanjaram, "250g", 22000, 1200, 8);
    await variant(vanjaram, "500g", 40000, 1200, 0);

    const box = await combo("coastal-box", 35000, 500, "/catalogue/harbour-starter-pack.jpg");
    const empty = await combo("empty-net", 28000, 500, "/catalogue/sunday-sadhya-combo.jpg");
    await pool.query(
      `INSERT INTO combo_translations (combo_id, locale, name, summary) VALUES
         ($1, 'en', 'Coastal box', 'Nethili 250g and Vanjaram 250g'),
         ($2, 'en', 'Empty net', 'Uses the sold-out 500g pickle')
       ON CONFLICT (combo_id, locale) DO UPDATE SET name = EXCLUDED.name, summary = EXCLUDED.summary`,
      [box, empty],
    );
    await pool.query(
      `INSERT INTO combo_translations (combo_id, locale, name, summary) VALUES
         ($1, 'ta', 'கடலோர பெட்டி', 'நெத்திலி 250 கிராம் மற்றும் வஞ்சரம் 250 கிராம். வரைவு தமிழ்.')
       ON CONFLICT (combo_id, locale) DO UPDATE SET name = EXCLUDED.name, summary = EXCLUDED.summary`,
      [box],
    );
    await pool.query(
      `INSERT INTO combo_components (combo_id, variant_id, quantity) VALUES ($1, $2, 1), ($1, $3, 1)
       ON CONFLICT (combo_id, variant_id) DO NOTHING`,
      [box, n250, v250],
    );
    const soldOut = await variant(vanjaram, "500g", 40000, 1200, 0);
    await pool.query(
      `INSERT INTO combo_components (combo_id, variant_id, quantity) VALUES ($1, $2, 1)
       ON CONFLICT (combo_id, variant_id) DO NOTHING`,
      [empty, soldOut],
    );

    const zone = await id(
      `INSERT INTO zones (name, charge_paise, free_above_paise) VALUES ('Zone A', 3000, 50000)
       ON CONFLICT (name) DO UPDATE SET charge_paise = EXCLUDED.charge_paise
       RETURNING id`,
    );
    await pool.query(
      `INSERT INTO localities (zone_id, locality, pin)
       SELECT $1, 'Nagercoil', '629001'
       WHERE NOT EXISTS (
         SELECT 1 FROM localities WHERE lower(locality) = lower('Nagercoil') AND pin = '629001'
       )`,
      [zone],
    );
    await pool.query(
      `INSERT INTO slots (name, capacity, cutoff_at)
       SELECT 'Evening run', 40, now() + interval '2 days'
       WHERE NOT EXISTS (SELECT 1 FROM slots WHERE name = 'Evening run')`,
    );
    await strings();
    await pool.query("COMMIT");
  } catch (error) {
    await pool.query("ROLLBACK");
    throw error;
  }
}

async function text(productId: number, locale: string, copy: {
  name: string;
  summary: string;
  label: string;
  ingredients: string;
  saltNote: string;
  shelfLife: string;
  howToPrepare: string;
  packing: string;
}) {
  await getPool().query(
    `INSERT INTO product_translations (
       product_id, locale, name, summary, label, ingredients, salt_note, shelf_life, how_to_prepare, packing_notes
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     ON CONFLICT (product_id, locale) DO UPDATE SET
       name = EXCLUDED.name, summary = EXCLUDED.summary, label = EXCLUDED.label,
       ingredients = EXCLUDED.ingredients, salt_note = EXCLUDED.salt_note,
       shelf_life = EXCLUDED.shelf_life, how_to_prepare = EXCLUDED.how_to_prepare,
       packing_notes = EXCLUDED.packing_notes`,
    [productId, locale, copy.name, copy.summary, copy.label, copy.ingredients, copy.saltNote, copy.shelfLife, copy.howToPrepare, copy.packing],
  );
}

async function variant(productId: number, size: string, price: number, tax: number, onHand: number) {
  const existing = await getPool().query<{ id: number }>(
    `SELECT id FROM variants WHERE product_id = $1 AND size_label = $2`,
    [productId, size],
  );
  if (existing.rows[0]) {
    await getPool().query(`UPDATE variants SET price_paise = $2, tax_rate_bps = $3 WHERE id = $1`, [existing.rows[0].id, price, tax]);
    return existing.rows[0].id;
  }
  const created = await id(
    `INSERT INTO variants (product_id, size_label, price_paise, tax_rate_bps) VALUES ($1,$2,$3,$4) RETURNING id`,
    [productId, size, price, tax],
  );
  if (onHand > 0) {
    await getPool().query(`SELECT apply_inventory($1, 'received', $2, 'sample catalogue', 'seed', NULL, NULL)`, [created, onHand]);
  }
  return created;
}

async function combo(slug: string, price: number, tax: number, image: string) {
  return id(
    `INSERT INTO combos (slug, price_paise, tax_rate_bps, image_path, active)
     VALUES ($1,$2,$3,$4,true)
     ON CONFLICT (slug) DO UPDATE SET price_paise = EXCLUDED.price_paise, image_path = EXCLUDED.image_path
     RETURNING id`,
    [slug, price, tax, image],
  );
}

// Only Tamil is seeded. An English row here would hide later edits to storeText.ts.
async function strings() {
  const tamil: [StoreTextKey, string][] = [
    ["home.deliveryStrip", "தேர்ந்த கன்னியாகுமரி பகுதிகளில் வீட்டு விநியோகம். வரைவு தமிழ்."],
    ["home.orderBefore", "அடுத்த நேர வரம்புக்கு முன் ஆர்டர் செய்யுங்கள். வரைவு தமிழ்."],
    ["home.checkArea", "உங்கள் பகுதியை பாருங்கள்"],
    ["home.heroTitle", "எங்கள் கடற்கரையின் சுவை"],
    ["home.heroBody", "கருவாடும் மீன் ஊறுகாயும் வீட்டுக்கு. வரைவு தமிழ்."],
    ["home.shopNow", "இப்போது வாங்குங்கள்"],
    ["home.productsTitle", "எங்கள் பொருட்கள்"],
    ["home.productsNote", "மாதிரி பொருட்கள், குறிச்சொற்கள், விலை. வரைவு தமிழ்."],
    ["home.viewDetails", "விவரம்"],
    ["home.forSize", "அளவு"],
    ["home.add", "சேர்"],
    ["home.outOfStock", "இருப்பில் இல்லை"],
    ["home.combosTitle", "தயார் கூட்டுப் பொதிகள்"],
    ["home.combosNote", "மாதிரி விலை. உறுதி செய்யப்படவில்லை. வரைவு தமிழ்."],
    ["home.youSave", "சேமிப்பு"],
    ["home.packTitle", "எப்படி அடைக்கிறோம்"],
    ["home.pack1", "சுத்தம் செய்து தயார் செய்கிறோம். வரைவு தமிழ்."],
    ["home.pack2", "மூடி பெயர் ஒட்டுகிறோம். வரைவு தமிழ்."],
    ["home.pack3", "வீட்டுக்கு கொண்டு செல்கிறோம். வரைவு தமிழ்."],
    ["home.deliveryTitle", "விநியோக கட்டணம்"],
    ["home.freeAbove", "இதற்கு மேல் இலவச விநியோகம்"],
    ["home.pinLabel", "அஞ்சல் குறியீடு"],
    ["home.pinCheck", "பார்"],
    ["home.pinChoose", "உங்கள் பகுதியை தேர்ந்தெடுங்கள். வரைவு தமிழ்."],
    ["home.pinYes", "நாங்கள் விநியோகிக்கும் இடம்"],
    ["home.pinNo", "இந்த அஞ்சல் குறியீட்டுக்கு இன்னும் விநியோகம் இல்லை. வரைவு தமிழ்."],
    ["home.pinLocalityNo", "அந்த பகுதிக்கு இன்னும் விநியோகம் இல்லை. வரைவு தமிழ்."],
    ["home.whatsapp", "வாட்ஸ்அப்பில் கேளுங்கள்"],
    ["nav.cart", "கூடை"],
    ["nav.viewCart", "கூடையை பார்"],
    ["nav.items", "பொருட்கள்"],
    ["nav.decrease", "அளவை குறை"],
    ["nav.increase", "அளவை கூட்டு"],
    ["footer.home", "முகப்பு"],
    ["footer.delivery", "விநியோக கொள்கை"],
    ["footer.contact", "தொடர்பு"],
    ["footer.faq", "கேள்விகள்"],
    ["footer.refund", "திரும்பப் பெறும் கொள்கை"],
    ["footer.privacy", "தனியுரிமை"],
    ["footer.terms", "விதிகள்"],
    ["product.back", "கருவாட்டுக்கு திரும்பு"],
    ["product.inStock", "இருப்பில் உள்ளது"],
    ["product.packSize", "பொதி அளவு"],
    ["product.deliverQuestion", "உங்களுக்கு விநியோகம் உண்டா?"],
    ["product.whatsapp", "இந்த பொருளைப் பற்றி வாட்ஸ்அப்பில் கேளுங்கள். வரைவு தமிழ்."],
    ["product.ingredients", "பொருட்கள்"],
    ["product.salt", "உப்பும் பயன்பாடும்"],
    ["product.shelf", "ஆயுளும் சேமிப்பும்"],
    ["product.prepare", "எப்படி சமைப்பது"],
    ["product.packing", "அடைப்பும் உரிமமும்"],
    ["product.add", "கூடையில் சேர்"],
    ["product.cutoff", "இதற்கு முன் ஆர்டர்"],
  ];
  for (const [key, value] of tamil) {
    await getPool().query(
      `INSERT INTO ui_strings (string_key, locale, value) VALUES ($1,'ta',$2)
       ON CONFLICT (string_key, locale) DO UPDATE SET value = EXCLUDED.value`,
      [key, value],
    );
  }
}

async function id(sql: string, params: unknown[] = []): Promise<number> {
  const result = await getPool().query<{ id: number }>(sql, params);
  return result.rows[0].id;
}

if (process.argv[1]?.endsWith("seedCatalogue.ts")) {
  await seedCatalogue();
  await closePool();
  console.log("Sample catalogue ready.");
}
