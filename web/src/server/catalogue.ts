import { formatRupees } from "../lib/money";
import { getPool } from "./db";

export { formatRupees };

export type Locale = "en" | "ta";

export type StoreCopy = {
  brandName: string;
  address: string;
  phoneDisplay: string;
  whatsappE164: string;
  orderHours: string;
  fssai: string;
  courierEnabled: boolean;
  courierChargePaise: number;
  courierFreeAbovePaise: number;
  courierEtaText: string;
  text: Record<string, string>;
};

export type VariantCard = {
  id: number;
  sizeLabel: string;
  pricePaise: number;
  sellable: number;
};

export type ProductCard = {
  id: number;
  slug: string;
  categorySlug: string;
  imagePath: string | null;
  name: string;
  /** Other-locale name for bilingual cards; null when missing or same as name. */
  altName: string | null;
  summary: string | null;
  label: string | null;
  fellBack: boolean;
  variants: VariantCard[];
};

export type ComboCard = {
  id: number;
  slug: string;
  imagePath: string | null;
  name: string;
  summary: string | null;
  pricePaise: number;
  componentValuePaise: number;
  savingsPaise: number;
  available: boolean;
  fellBack: boolean;
};

export type ProductDetail = ProductCard & {
  ingredients: string | null;
  saltNote: string | null;
  shelfLife: string | null;
  howToPrepare: string | null;
  packingNotes: string | null;
  cutoffAt: Date | null;
};

const textKeys = [
  "home.deliveryStrip",
  "home.orderBefore",
  "home.checkArea",
  "home.heroTitle",
  "home.heroBody",
  "home.shopNow",
  "home.productsTitle",
  "home.productsNote",
  "home.viewDetails",
  "home.forSize",
  "home.add",
  "home.outOfStock",
  "home.combosTitle",
  "home.combosNote",
  "home.youSave",
  "home.packTitle",
  "home.pack1",
  "home.pack2",
  "home.pack3",
  "home.deliveryTitle",
  "home.freeAbove",
  "home.pinLabel",
  "home.pinCheck",
  "home.pinChoose",
  "home.pinYes",
  "home.pinNo",
  "home.pinLocalityNo",
  "home.whatsapp",
  "nav.cart",
  "nav.viewCart",
  "nav.items",
  "nav.decrease",
  "nav.increase",
  "footer.home",
  "footer.delivery",
  "footer.contact",
  "footer.faq",
  "footer.refund",
  "footer.privacy",
  "footer.terms",
  "product.back",
  "product.inStock",
  "product.packSize",
  "product.deliverQuestion",
  "product.whatsapp",
  "product.ingredients",
  "product.salt",
  "product.shelf",
  "product.prepare",
  "product.packing",
  "product.add",
  "product.cutoff",
] as const;

export async function loadStore(locale: Locale): Promise<StoreCopy> {
  const settings = await getPool().query<{
    brand_name: string;
    address: string;
    phone_display: string;
    whatsapp_e164: string;
    order_hours: string;
    fssai: string;
    courier_enabled: boolean;
    courier_charge_paise: number;
    courier_free_above_paise: number;
    courier_eta_text: string;
  }>(
    `SELECT brand_name, address, phone_display, whatsapp_e164, order_hours, fssai,
            courier_enabled, courier_charge_paise, courier_free_above_paise, courier_eta_text
     FROM settings WHERE id = 1`,
  );
  const strings = await getPool().query<{ string_key: string; locale: string; value: string }>(
    `SELECT string_key, locale, value FROM ui_strings WHERE string_key = ANY($1::text[]) AND locale IN ($2, 'en')`,
    [textKeys, locale],
  );
  const text: Record<string, string> = {};
  for (const key of textKeys) {
    const rows = strings.rows.filter((row) => row.string_key === key);
    const chosen = rows.find((row) => row.locale === locale) ?? rows.find((row) => row.locale === "en");
    text[key] = chosen?.value ?? key;
  }
  const row = settings.rows[0];
  return {
    brandName: row?.brand_name ?? "Kumari Fish Market",
    address: row?.address ?? "",
    phoneDisplay: row?.phone_display ?? "",
    whatsappE164: row?.whatsapp_e164 ?? "",
    orderHours: row?.order_hours ?? "",
    fssai: row?.fssai ?? "",
    courierEnabled: row?.courier_enabled ?? true,
    courierChargePaise: row?.courier_charge_paise ?? 9900,
    courierFreeAbovePaise: row?.courier_free_above_paise ?? 120000,
    courierEtaText:
      row?.courier_eta_text ?? "Orders before 2 PM dispatch same day · 3–5 working days",
    text,
  };
}

export async function listCatalogue(locale: Locale): Promise<{ products: ProductCard[]; combos: ComboCard[] }> {
  const products = await getPool().query<{
    id: number;
    slug: string;
    category_slug: string | null;
    image_path: string | null;
    name: string;
    alt_name: string | null;
    summary: string | null;
    label: string | null;
    fell_back: boolean;
  }>(
    `SELECT p.id, p.slug, p.category_slug, p.image_path,
            COALESCE(loc.name, en.name) AS name,
            CASE
              WHEN $1 = 'ta' THEN en.name
              ELSE ta.name
            END AS alt_name,
            COALESCE(loc.summary, en.summary) AS summary,
            COALESCE(loc.label, en.label) AS label,
            (loc.name IS NULL AND $1 <> 'en') AS fell_back
     FROM products p
     JOIN product_translations en ON en.product_id = p.id AND en.locale = 'en'
     LEFT JOIN product_translations loc ON loc.product_id = p.id AND loc.locale = $1
     LEFT JOIN product_translations ta ON ta.product_id = p.id AND ta.locale = 'ta'
     ORDER BY p.id`,
    [locale],
  );
  const variants = await getPool().query<{
    id: number;
    product_id: number;
    size_label: string;
    price_paise: number;
    sellable: number;
  }>(
    `SELECT id, product_id, size_label, price_paise,
            (on_hand - reserved - committed) AS sellable
     FROM variants
     ORDER BY product_id, price_paise`,
  );
  const productCards: ProductCard[] = products.rows.map((product) => {
    const altName = product.alt_name && product.alt_name !== product.name ? product.alt_name : null;
    return {
      id: product.id,
      slug: product.slug,
      categorySlug: product.category_slug ?? "other",
      imagePath: product.image_path,
      name: product.name,
      altName,
      summary: product.summary,
      label: product.label,
      fellBack: product.fell_back,
      variants: variants.rows
        .filter((variant) => variant.product_id === product.id)
        .map((variant) => ({
          id: variant.id,
          sizeLabel: variant.size_label,
          pricePaise: variant.price_paise,
          sellable: variant.sellable,
        })),
    };
  });

  const combos = await getPool().query<{
    id: number;
    slug: string;
    image_path: string | null;
    price_paise: number;
    name: string;
    summary: string | null;
    fell_back: boolean;
    component_value: number;
    available: boolean;
  }>(
    `SELECT c.id, c.slug, c.image_path, c.price_paise,
            COALESCE(loc.name, en.name) AS name,
            COALESCE(loc.summary, en.summary) AS summary,
            (loc.name IS NULL AND $1 <> 'en') AS fell_back,
            COALESCE((
              SELECT SUM(v.price_paise * cc.quantity)::bigint
              FROM combo_components cc
              JOIN variants v ON v.id = cc.variant_id
              WHERE cc.combo_id = c.id
            ), 0) AS component_value,
            c.active
            AND EXISTS (SELECT 1 FROM combo_components cc WHERE cc.combo_id = c.id)
            AND NOT EXISTS (
              SELECT 1
              FROM combo_components cc
              JOIN variants v ON v.id = cc.variant_id
              WHERE cc.combo_id = c.id
                AND (v.on_hand - v.reserved - v.committed) < cc.quantity
            ) AS available
     FROM combos c
     JOIN combo_translations en ON en.combo_id = c.id AND en.locale = 'en'
     LEFT JOIN combo_translations loc ON loc.combo_id = c.id AND loc.locale = $1
     ORDER BY c.id`,
    [locale],
  );
  return {
    products: productCards,
    combos: combos.rows.map((combo) => {
      const componentValuePaise = Number(combo.component_value);
      return {
        id: combo.id,
        slug: combo.slug,
        imagePath: combo.image_path,
        name: combo.name,
        summary: combo.summary,
        pricePaise: combo.price_paise,
        componentValuePaise,
        savingsPaise: Math.max(0, componentValuePaise - combo.price_paise),
        available: combo.available,
        fellBack: combo.fell_back,
      };
    }),
  };
}

export async function getProduct(slug: string, locale: Locale): Promise<ProductDetail | null> {
  const { products } = await listCatalogue(locale);
  const product = products.find((item) => item.slug === slug);
  if (!product) return null;
  const detail = await getPool().query<{
    ingredients: string | null;
    salt_note: string | null;
    shelf_life: string | null;
    how_to_prepare: string | null;
    packing_notes: string | null;
  }>(
    `SELECT COALESCE(loc.ingredients, en.ingredients) AS ingredients,
            COALESCE(loc.salt_note, en.salt_note) AS salt_note,
            COALESCE(loc.shelf_life, en.shelf_life) AS shelf_life,
            COALESCE(loc.how_to_prepare, en.how_to_prepare) AS how_to_prepare,
            COALESCE(loc.packing_notes, en.packing_notes) AS packing_notes
     FROM products p
     JOIN product_translations en ON en.product_id = p.id AND en.locale = 'en'
     LEFT JOIN product_translations loc ON loc.product_id = p.id AND loc.locale = $2
     WHERE p.slug = $1`,
    [slug, locale],
  );
  const cutoff = await getPool().query<{ cutoff_at: Date }>(
    `SELECT cutoff_at FROM slots WHERE cutoff_at > now() ORDER BY cutoff_at LIMIT 1`,
  );
  const row = detail.rows[0];
  return {
    ...product,
    ingredients: row?.ingredients ?? null,
    saltNote: row?.salt_note ?? null,
    shelfLife: row?.shelf_life ?? null,
    howToPrepare: row?.how_to_prepare ?? null,
    packingNotes: row?.packing_notes ?? null,
    cutoffAt: cutoff.rows[0]?.cutoff_at ?? null,
  };
}

export async function deliveryCovers(locality: string, pin: string): Promise<boolean> {
  const result = await getPool().query(
    `SELECT 1
     FROM localities l
     WHERE lower(l.locality) = lower($1) AND l.pin = $2`,
    [locality.trim(), pin.trim()],
  );
  return result.rowCount === 1;
}

export type CourierSettings = {
  courierEnabled: boolean;
  courierChargePaise: number;
  courierFreeAbovePaise: number;
  courierEtaText: string;
};

export async function readCourierSettings(): Promise<CourierSettings> {
  const result = await getPool().query<{
    courier_enabled: boolean;
    courier_charge_paise: number;
    courier_free_above_paise: number;
    courier_eta_text: string;
  }>(
    `SELECT courier_enabled, courier_charge_paise, courier_free_above_paise, courier_eta_text
     FROM settings WHERE id = 1`,
  );
  const row = result.rows[0];
  return {
    courierEnabled: row?.courier_enabled ?? true,
    courierChargePaise: row?.courier_charge_paise ?? 9900,
    courierFreeAbovePaise: row?.courier_free_above_paise ?? 120000,
    courierEtaText:
      row?.courier_eta_text ?? "Orders before 2 PM dispatch same day · 3–5 working days",
  };
}

export async function localitiesForPin(pin: string): Promise<{ locality: string; chargePaise: number; freeAbovePaise: number }[]> {
  const result = await getPool().query<{ locality: string; charge_paise: number; free_above_paise: number }>(
    `SELECT l.locality, z.charge_paise, z.free_above_paise
     FROM localities l
     JOIN zones z ON z.id = l.zone_id
     WHERE l.pin = $1
     ORDER BY l.locality`,
    [pin.trim()],
  );
  return result.rows.map((row) => ({
    locality: row.locality,
    chargePaise: row.charge_paise,
    freeAbovePaise: row.free_above_paise,
  }));
}
