import { getPool, withTx } from "./db";
import { DomainError } from "./errors";
import { applyInventory, writeAudit } from "./inventory";

export type OpsVariant = {
  id: number;
  sizeLabel: string;
  pricePaise: number;
  taxRateBps: number;
  onHand: number;
  reserved: number;
  committed: number;
  sellable: number;
  /** variants has no active column in 001_business.sql; storefront availability is sellable > 0. */
  active: boolean;
};

export type OpsProduct = {
  id: number;
  slug: string;
  categorySlug: string;
  imagePath: string | null;
  nameEn: string;
  nameTa: string | null;
  summaryEn: string | null;
  labelEn: string | null;
  shelfLifeEn: string | null;
  saltNoteEn: string | null;
  packingNotesEn: string | null;
  ingredientsEn: string | null;
  howToPrepareEn: string | null;
  bonesEn: string | null;
  textureEn: string | null;
  soakEn: string | null;
  bestDishesEn: string | null;
  /** Derived from whether any variant is sellable. Archived products stay listed in ops so they can be restored. */
  active: boolean;
  archived: boolean;
  variants: OpsVariant[];
};

export type OpsComboComponent = {
  variantId: number;
  productNameEn: string;
  sizeLabel: string;
  quantity: number;
  sellable: number;
};

export type OpsCombo = {
  id: number;
  slug: string;
  nameEn: string;
  summaryEn: string | null;
  pricePaise: number;
  imagePath: string | null;
  active: boolean;
  componentSummary: string;
  components: OpsComboComponent[];
};

export type OpsProductsData = {
  products: OpsProduct[];
  combos: OpsCombo[];
};

export async function listOpsProducts(): Promise<OpsProductsData> {
  const pool = getPool();

  const [productsResult, variantsResult, combosResult, componentsResult] = await Promise.all([
    pool.query<{
      id: number;
      slug: string;
      category_slug: string | null;
      image_path: string | null;
      name_en: string;
      name_ta: string | null;
      summary_en: string | null;
      label_en: string | null;
      shelf_life_en: string | null;
      salt_note_en: string | null;
      packing_notes_en: string | null;
      ingredients_en: string | null;
      how_to_prepare_en: string | null;
      bones_en: string | null;
      texture_en: string | null;
      soak_en: string | null;
      best_dishes_en: string | null;
      archived: boolean;
    }>(
      `SELECT
        p.id,
        p.slug,
        p.category_slug,
        p.image_path,
        p.archived,
        COALESCE(en.name, p.slug) AS name_en,
        ta.name AS name_ta,
        en.summary AS summary_en,
        en.label AS label_en,
        en.shelf_life AS shelf_life_en,
        en.salt_note AS salt_note_en,
        en.packing_notes AS packing_notes_en,
        en.ingredients AS ingredients_en,
        en.how_to_prepare AS how_to_prepare_en,
        en.bones AS bones_en,
        en.texture AS texture_en,
        en.soak AS soak_en,
        en.best_dishes AS best_dishes_en
      FROM products p
      LEFT JOIN product_translations en ON en.product_id = p.id AND en.locale = 'en'
      LEFT JOIN product_translations ta ON ta.product_id = p.id AND ta.locale = 'ta'
      ORDER BY p.id ASC`,
    ),
    pool.query<{
      id: number;
      product_id: number;
      size_label: string;
      price_paise: number;
      tax_rate_bps: number;
      on_hand: number;
      reserved: number;
      committed: number;
      sellable: number;
    }>(
      `SELECT
        id,
        product_id,
        size_label,
        price_paise,
        tax_rate_bps,
        on_hand,
        reserved,
        committed,
        (on_hand - reserved - committed) AS sellable
      FROM variants
      ORDER BY product_id ASC, price_paise ASC, id ASC`,
    ),
    pool.query<{
      id: number;
      slug: string;
      price_paise: number;
      image_path: string | null;
      active: boolean;
      name_en: string;
      summary_en: string | null;
    }>(
      `SELECT
        c.id,
        c.slug,
        c.price_paise,
        c.image_path,
        c.active,
        COALESCE(en.name, c.slug) AS name_en,
        en.summary AS summary_en
      FROM combos c
      LEFT JOIN combo_translations en ON en.combo_id = c.id AND en.locale = 'en'
      ORDER BY c.id ASC`,
    ),
    pool.query<{
      combo_id: number;
      variant_id: number;
      quantity: number;
      size_label: string;
      product_name_en: string;
      sellable: number;
    }>(
      `SELECT
        cc.combo_id,
        cc.variant_id,
        cc.quantity,
        v.size_label,
        COALESCE(pt.name, p.slug) AS product_name_en,
        (v.on_hand - v.reserved - v.committed) AS sellable
      FROM combo_components cc
      JOIN variants v ON v.id = cc.variant_id
      JOIN products p ON p.id = v.product_id
      LEFT JOIN product_translations pt ON pt.product_id = p.id AND pt.locale = 'en'
      ORDER BY cc.combo_id ASC, cc.variant_id ASC`,
    ),
  ]);

  const variantsByProductId = new Map<number, OpsVariant[]>();
  for (const row of variantsResult.rows) {
    const list = variantsByProductId.get(row.product_id) ?? [];
    list.push({
      id: row.id,
      sizeLabel: row.size_label,
      pricePaise: row.price_paise,
      taxRateBps: row.tax_rate_bps,
      onHand: row.on_hand,
      reserved: row.reserved,
      committed: row.committed,
      sellable: row.sellable,
      active: row.sellable > 0,
    });
    variantsByProductId.set(row.product_id, list);
  }

  const products: OpsProduct[] = productsResult.rows.map((row) => {
    const variants = variantsByProductId.get(row.id) ?? [];
    return {
      id: row.id,
      slug: row.slug,
      categorySlug: row.category_slug ?? "other",
      imagePath: row.image_path,
      nameEn: row.name_en,
      nameTa: row.name_ta,
      summaryEn: row.summary_en,
      labelEn: row.label_en,
      shelfLifeEn: row.shelf_life_en,
      saltNoteEn: row.salt_note_en,
      packingNotesEn: row.packing_notes_en,
      ingredientsEn: row.ingredients_en,
      howToPrepareEn: row.how_to_prepare_en,
      bonesEn: row.bones_en,
      textureEn: row.texture_en,
      soakEn: row.soak_en,
      bestDishesEn: row.best_dishes_en,
      active: variants.some((v) => v.sellable > 0),
      archived: row.archived,
      variants,
    };
  });

  const componentsByComboId = new Map<number, OpsComboComponent[]>();
  for (const row of componentsResult.rows) {
    const list = componentsByComboId.get(row.combo_id) ?? [];
    list.push({
      variantId: row.variant_id,
      productNameEn: row.product_name_en,
      sizeLabel: row.size_label,
      quantity: row.quantity,
      sellable: row.sellable,
    });
    componentsByComboId.set(row.combo_id, list);
  }

  const combos: OpsCombo[] = combosResult.rows.map((row) => {
    const components = componentsByComboId.get(row.id) ?? [];
    const componentSummary =
      components.length > 0
        ? components
            .map((c) => `${c.quantity} × ${c.productNameEn} (${c.sizeLabel})`)
            .join(", ")
        : "No components linked";
    return {
      id: row.id,
      slug: row.slug,
      nameEn: row.name_en,
      summaryEn: row.summary_en,
      pricePaise: row.price_paise,
      imagePath: row.image_path,
      active: row.active,
      componentSummary,
      components,
    };
  });

  return { products, combos };
}

export async function updateVariantStockAndPrice(input: {
  variantId: number;
  pricePaise: number;
  onHand: number;
  active?: boolean;
  actor: string;
}): Promise<OpsVariant> {
  if (!Number.isInteger(input.variantId) || input.variantId <= 0) {
    throw new DomainError("VALIDATION", "A valid variantId is required.");
  }
  if (!Number.isInteger(input.pricePaise) || input.pricePaise < 0) {
    throw new DomainError("VALIDATION", "Price must be ₹0 or higher.");
  }
  if (!Number.isInteger(input.onHand) || input.onHand < 0) {
    throw new DomainError("VALIDATION", "On-hand stock must be a whole number (0 or higher).");
  }

  return withTx(async (client) => {
    const existing = await client.query<{
      id: number;
      size_label: string;
      price_paise: number;
      tax_rate_bps: number;
      on_hand: number;
      reserved: number;
      committed: number;
    }>(
      `SELECT id, size_label, price_paise, tax_rate_bps, on_hand, reserved, committed
       FROM variants
       WHERE id = $1
       FOR UPDATE`,
      [input.variantId],
    );

    const row = existing.rows[0];
    if (!row) {
      throw new DomainError("NOT_FOUND", "Variant not found.");
    }

    const minAllowed = row.reserved + row.committed;
    if (input.onHand < minAllowed) {
      throw new DomainError(
        "STOCK",
        `On-hand stock cannot be lower than ${minAllowed} (${row.reserved} reserved + ${row.committed} committed).`,
      );
    }

    if (input.pricePaise !== row.price_paise) {
      await client.query(
        `UPDATE variants
         SET price_paise = $2
         WHERE id = $1`,
        [input.variantId, input.pricePaise],
      );
    }

    // Route on_hand changes through apply_inventory so inventory_movements stays in sync.
    const delta = input.onHand - row.on_hand;
    if (delta > 0) {
      await applyInventory(client, {
        variantId: input.variantId,
        type: "received",
        quantity: delta,
        actor: input.actor,
        reason: "ops stock adjustment",
      });
    } else if (delta < 0) {
      await applyInventory(client, {
        variantId: input.variantId,
        type: "damage_sellable",
        quantity: Math.abs(delta),
        actor: input.actor,
        reason: "ops stock adjustment",
      });
    }

    await writeAudit(client, {
      entity: "variant",
      entityId: input.variantId,
      action: "ops_update_variant",
      actor: input.actor,
      details: {
        sizeLabel: row.size_label,
        before: {
          pricePaise: row.price_paise,
          onHand: row.on_hand,
        },
        after: {
          pricePaise: input.pricePaise,
          onHand: input.onHand,
        },
      },
    });

    const sellable = input.onHand - row.reserved - row.committed;
    return {
      id: row.id,
      sizeLabel: row.size_label,
      pricePaise: input.pricePaise,
      taxRateBps: row.tax_rate_bps,
      onHand: input.onHand,
      reserved: row.reserved,
      committed: row.committed,
      sellable,
      active: sellable > 0,
    };
  });
}

export type NewVariantInput = {
  sizeLabel: string;
  pricePaise: number;
  onHand: number;
  taxRateBps?: number;
};

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ALLOWED_CATEGORIES = new Set(["karuvadu", "oorugai"]);

function validateProductImagePath(raw: string): string {
  const imagePath = raw.trim();
  const pathWithoutQuery = imagePath.split("?")[0] ?? "";
  const isLocalCatalogue =
    imagePath.startsWith("/catalogue/") &&
    !imagePath.includes("..") &&
    !imagePath.includes("\\") &&
    /\.(jpg|jpeg|png|webp|svg)$/i.test(pathWithoutQuery);
  const isPayloadMedia =
    imagePath.startsWith("/api/media/file/") &&
    pathWithoutQuery.length > "/api/media/file/".length &&
    !imagePath.includes("..") &&
    !imagePath.includes("\\") &&
    !/\s/.test(imagePath) &&
    /\.(jpg|jpeg|png|webp|gif|avif|svg)$/i.test(pathWithoutQuery);

  if (!isLocalCatalogue && !isPayloadMedia) {
    throw new DomainError(
      "VALIDATION",
      "Choose a valid local /catalogue/ photo or upload an image via /api/media.",
    );
  }
  return imagePath;
}

function cleanOptionalText(value?: string): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export async function createProductWithVariants(input: {
  slug: string;
  categorySlug: string;
  imagePath: string;
  nameEn: string;
  nameTa?: string;
  summaryEn?: string;
  labelEn?: string;
  shelfLifeEn?: string;
  saltNoteEn?: string;
  packingNotesEn?: string;
  ingredientsEn?: string;
  howToPrepareEn?: string;
  bonesEn?: string;
  textureEn?: string;
  soakEn?: string;
  bestDishesEn?: string;
  variants: NewVariantInput[];
  actor: string;
}): Promise<{ productId: number; slug: string }> {
  const slug = input.slug.trim().toLowerCase();
  if (!SLUG_PATTERN.test(slug)) {
    throw new DomainError(
      "VALIDATION",
      "Slug must contain only lowercase letters, numbers, and hyphens (e.g. nethili-karuvadu).",
    );
  }

  const categorySlug = input.categorySlug.trim().toLowerCase();
  if (!ALLOWED_CATEGORIES.has(categorySlug)) {
    throw new DomainError("VALIDATION", "Category must be karuvadu or oorugai.");
  }

  const imagePath = validateProductImagePath(input.imagePath);

  const nameEn = input.nameEn.trim();
  if (!nameEn) {
    throw new DomainError("VALIDATION", "English product name is required.");
  }

  if (!Array.isArray(input.variants) || input.variants.length === 0) {
    throw new DomainError("VALIDATION", "Add at least one pack size variant.");
  }

  const seenSizes = new Set<string>();
  const normalizedVariants = input.variants.map((variant) => {
    const sizeLabel = variant.sizeLabel.trim();
    if (!sizeLabel) {
      throw new DomainError("VALIDATION", "Each variant needs a pack size label (e.g. 250g).");
    }
    const sizeKey = sizeLabel.toLowerCase();
    if (seenSizes.has(sizeKey)) {
      throw new DomainError("VALIDATION", `Duplicate pack size "${sizeLabel}".`);
    }
    seenSizes.add(sizeKey);

    if (!Number.isInteger(variant.pricePaise) || variant.pricePaise < 0) {
      throw new DomainError("VALIDATION", `Price for ${sizeLabel} must be ₹0 or higher.`);
    }
    if (!Number.isInteger(variant.onHand) || variant.onHand < 0) {
      throw new DomainError("VALIDATION", `On-hand stock for ${sizeLabel} must be 0 or higher.`);
    }

    // Default GST matches seedCatalogue: 5% (500 bps) for karuvadu, 12% (1200 bps) for oorugai.
    const defaultTaxBps = categorySlug === "oorugai" ? 1200 : 500;
    const taxRateBps =
      variant.taxRateBps !== undefined ? variant.taxRateBps : defaultTaxBps;
    if (!Number.isInteger(taxRateBps) || taxRateBps < 0) {
      throw new DomainError("VALIDATION", `Tax rate for ${sizeLabel} must be 0 or higher.`);
    }

    return {
      sizeLabel,
      pricePaise: variant.pricePaise,
      onHand: variant.onHand,
      taxRateBps,
    };
  });

  return withTx(async (client) => {
    let productId: number;
    try {
      const created = await client.query<{ id: number }>(
        `INSERT INTO products (slug, category_slug, image_path)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [slug, categorySlug, imagePath],
      );
      productId = created.rows[0].id;
    } catch (error) {
      if ((error as { code?: string }).code === "23505") {
        throw new DomainError("CONFLICT", `A product with slug "${slug}" already exists.`);
      }
      throw error;
    }

    await client.query(
      `INSERT INTO product_translations (
         product_id, locale, name, summary, label,
         ingredients, salt_note, shelf_life, how_to_prepare, packing_notes,
         bones, texture, soak, best_dishes
       ) VALUES ($1, 'en', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [
        productId,
        nameEn,
        cleanOptionalText(input.summaryEn),
        cleanOptionalText(input.labelEn),
        cleanOptionalText(input.ingredientsEn),
        cleanOptionalText(input.saltNoteEn),
        cleanOptionalText(input.shelfLifeEn),
        cleanOptionalText(input.howToPrepareEn),
        cleanOptionalText(input.packingNotesEn),
        cleanOptionalText(input.bonesEn),
        cleanOptionalText(input.textureEn),
        cleanOptionalText(input.soakEn),
        cleanOptionalText(input.bestDishesEn),
      ],
    );

    const nameTa = cleanOptionalText(input.nameTa);
    if (nameTa) {
      await client.query(
        `INSERT INTO product_translations (product_id, locale, name)
         VALUES ($1, 'ta', $2)`,
        [productId, nameTa],
      );
    }

    for (const variant of normalizedVariants) {
      const insertedVariant = await client.query<{ id: number }>(
        `INSERT INTO variants (product_id, size_label, price_paise, tax_rate_bps, on_hand)
         VALUES ($1, $2, $3, $4, 0)
         RETURNING id`,
        [productId, variant.sizeLabel, variant.pricePaise, variant.taxRateBps],
      );
      if (variant.onHand > 0) {
        await applyInventory(client, {
          variantId: insertedVariant.rows[0].id,
          type: "received",
          quantity: variant.onHand,
          actor: input.actor,
          reason: "ops product create",
        });
      }
    }

    await writeAudit(client, {
      entity: "product",
      entityId: productId,
      action: "ops_create_product",
      actor: input.actor,
      details: {
        slug,
        categorySlug,
        nameEn,
        variants: normalizedVariants.map((v) => ({
          sizeLabel: v.sizeLabel,
          pricePaise: v.pricePaise,
          onHand: v.onHand,
        })),
      },
    });

    return { productId, slug };
  });
}

export async function updateProductDetails(input: {
  productId: number;
  categorySlug: string;
  imagePath: string;
  nameEn: string;
  nameTa?: string;
  summaryEn?: string;
  labelEn?: string;
  shelfLifeEn?: string;
  saltNoteEn?: string;
  packingNotesEn?: string;
  ingredientsEn?: string;
  howToPrepareEn?: string;
  bonesEn?: string;
  textureEn?: string;
  soakEn?: string;
  bestDishesEn?: string;
  actor: string;
}): Promise<{ productId: number; slug: string }> {
  if (!Number.isInteger(input.productId) || input.productId <= 0) {
    throw new DomainError("VALIDATION", "A valid productId is required.");
  }

  const categorySlug = input.categorySlug.trim().toLowerCase();
  if (!ALLOWED_CATEGORIES.has(categorySlug)) {
    throw new DomainError("VALIDATION", "Category must be karuvadu or oorugai.");
  }

  const imagePath = validateProductImagePath(input.imagePath);

  const nameEn = input.nameEn.trim();
  if (!nameEn) {
    throw new DomainError("VALIDATION", "English product name is required.");
  }

  return withTx(async (client) => {
    const existing = await client.query<{
      id: number;
      slug: string;
      category_slug: string | null;
      image_path: string | null;
    }>(
      `SELECT id, slug, category_slug, image_path
       FROM products
       WHERE id = $1
       FOR UPDATE`,
      [input.productId],
    );

    const row = existing.rows[0];
    if (!row) {
      throw new DomainError("NOT_FOUND", "Product not found.");
    }

    await client.query(
      `UPDATE products
       SET category_slug = $2, image_path = $3
       WHERE id = $1`,
      [input.productId, categorySlug, imagePath],
    );

    await client.query(
      `INSERT INTO product_translations (
         product_id, locale, name, summary, label,
         ingredients, salt_note, shelf_life, how_to_prepare, packing_notes,
         bones, texture, soak, best_dishes
       ) VALUES ($1, 'en', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       ON CONFLICT (product_id, locale) DO UPDATE SET
         name = EXCLUDED.name,
         summary = EXCLUDED.summary,
         label = EXCLUDED.label,
         ingredients = EXCLUDED.ingredients,
         salt_note = EXCLUDED.salt_note,
         shelf_life = EXCLUDED.shelf_life,
         how_to_prepare = EXCLUDED.how_to_prepare,
         packing_notes = EXCLUDED.packing_notes,
         bones = EXCLUDED.bones,
         texture = EXCLUDED.texture,
         soak = EXCLUDED.soak,
         best_dishes = EXCLUDED.best_dishes`,
      [
        input.productId,
        nameEn,
        cleanOptionalText(input.summaryEn),
        cleanOptionalText(input.labelEn),
        cleanOptionalText(input.ingredientsEn),
        cleanOptionalText(input.saltNoteEn),
        cleanOptionalText(input.shelfLifeEn),
        cleanOptionalText(input.howToPrepareEn),
        cleanOptionalText(input.packingNotesEn),
        cleanOptionalText(input.bonesEn),
        cleanOptionalText(input.textureEn),
        cleanOptionalText(input.soakEn),
        cleanOptionalText(input.bestDishesEn),
      ],
    );

    const nameTa = cleanOptionalText(input.nameTa);
    if (nameTa) {
      await client.query(
        `INSERT INTO product_translations (product_id, locale, name)
         VALUES ($1, 'ta', $2)
         ON CONFLICT (product_id, locale) DO UPDATE SET
           name = EXCLUDED.name`,
        [input.productId, nameTa],
      );
    } else if (input.nameTa !== undefined) {
      await client.query(
        `DELETE FROM product_translations
         WHERE product_id = $1 AND locale = 'ta'`,
        [input.productId],
      );
    }

    await writeAudit(client, {
      entity: "product",
      entityId: input.productId,
      action: "ops_update_product",
      actor: input.actor,
      details: {
        slug: row.slug,
        before: {
          categorySlug: row.category_slug,
          imagePath: row.image_path,
        },
        after: {
          categorySlug,
          imagePath,
          nameEn,
          nameTa,
        },
      },
    });

    return { productId: row.id, slug: row.slug };
  });
}

export async function addVariantToProduct(input: {
  productId: number;
  sizeLabel: string;
  pricePaise: number;
  onHand: number;
  actor: string;
}): Promise<OpsVariant> {
  if (!Number.isInteger(input.productId) || input.productId <= 0) {
    throw new DomainError("VALIDATION", "A valid productId is required.");
  }

  const sizeLabel = input.sizeLabel.trim();
  if (!sizeLabel) {
    throw new DomainError("VALIDATION", "Pack size label is required (e.g. 250g, 500g, 1kg).");
  }

  if (!Number.isInteger(input.pricePaise) || input.pricePaise < 0) {
    throw new DomainError("VALIDATION", "Price must be ₹0 or higher.");
  }

  if (!Number.isInteger(input.onHand) || input.onHand < 0) {
    throw new DomainError("VALIDATION", "Initial on-hand stock must be a whole number (0 or higher).");
  }

  return withTx(async (client) => {
    const productResult = await client.query<{
      id: number;
      slug: string;
      category_slug: string | null;
    }>(
      `SELECT id, slug, category_slug
       FROM products
       WHERE id = $1
       FOR UPDATE`,
      [input.productId],
    );

    const product = productResult.rows[0];
    if (!product) {
      throw new DomainError("NOT_FOUND", "Product not found.");
    }

    const dupCheck = await client.query(
      `SELECT 1
       FROM variants
       WHERE product_id = $1 AND lower(size_label) = lower($2)`,
      [input.productId, sizeLabel],
    );
    if ((dupCheck.rowCount ?? 0) > 0) {
      throw new DomainError("CONFLICT", `Pack size "${sizeLabel}" already exists for this product.`);
    }

    // Default GST matches seedCatalogue: 5% (500 bps) for karuvadu, 12% (1200 bps) for oorugai.
    const taxRateBps = product.category_slug === "oorugai" ? 1200 : 500;

    let variantId: number;
    try {
      const inserted = await client.query<{ id: number }>(
        `INSERT INTO variants (product_id, size_label, price_paise, tax_rate_bps, on_hand)
         VALUES ($1, $2, $3, $4, 0)
         RETURNING id`,
        [input.productId, sizeLabel, input.pricePaise, taxRateBps],
      );
      variantId = inserted.rows[0].id;
    } catch (error) {
      if ((error as { code?: string }).code === "23505") {
        throw new DomainError("CONFLICT", `Pack size "${sizeLabel}" already exists for this product.`);
      }
      throw error;
    }

    if (input.onHand > 0) {
      await applyInventory(client, {
        variantId,
        type: "received",
        quantity: input.onHand,
        actor: input.actor,
        reason: "ops add variant",
      });
    }

    await writeAudit(client, {
      entity: "variant",
      entityId: variantId,
      action: "ops_add_variant",
      actor: input.actor,
      details: {
        productId: input.productId,
        slug: product.slug,
        sizeLabel,
        pricePaise: input.pricePaise,
        taxRateBps,
        onHand: input.onHand,
      },
    });

    return {
      id: variantId,
      sizeLabel,
      pricePaise: input.pricePaise,
      taxRateBps,
      onHand: input.onHand,
      reserved: 0,
      committed: 0,
      sellable: input.onHand,
      active: input.onHand > 0,
    };
  });
}

export async function toggleComboActive(input: {
  comboId: number;
  active: boolean;
  pricePaise: number;
  actor: string;
}): Promise<{ id: number; active: boolean; pricePaise: number }> {
  if (!Number.isInteger(input.comboId) || input.comboId <= 0) {
    throw new DomainError("VALIDATION", "A valid comboId is required.");
  }
  if (typeof input.active !== "boolean") {
    throw new DomainError("VALIDATION", "active must be a boolean.");
  }
  if (!Number.isInteger(input.pricePaise) || input.pricePaise < 0) {
    throw new DomainError("VALIDATION", "Combo price must be ₹0 or higher.");
  }

  return withTx(async (client) => {
    const existing = await client.query<{
      id: number;
      slug: string;
      price_paise: number;
      active: boolean;
    }>(
      `SELECT id, slug, price_paise, active
       FROM combos
       WHERE id = $1
       FOR UPDATE`,
      [input.comboId],
    );

    const row = existing.rows[0];
    if (!row) {
      throw new DomainError("NOT_FOUND", "Combo not found.");
    }

    await client.query(
      `UPDATE combos
       SET active = $2, price_paise = $3
       WHERE id = $1`,
      [input.comboId, input.active, input.pricePaise],
    );

    await writeAudit(client, {
      entity: "combo",
      entityId: input.comboId,
      action: "ops_update_combo",
      actor: input.actor,
      details: {
        slug: row.slug,
        before: {
          active: row.active,
          pricePaise: row.price_paise,
        },
        after: {
          active: input.active,
          pricePaise: input.pricePaise,
        },
      },
    });

    return {
      id: row.id,
      active: input.active,
      pricePaise: input.pricePaise,
    };
  });
}

export async function setProductArchived(input: {
  productId: number;
  archived: boolean;
  actor: string;
}): Promise<{ productId: number; archived: boolean }> {
  if (!Number.isInteger(input.productId) || input.productId <= 0) {
    throw new DomainError("VALIDATION", "A valid productId is required.");
  }
  if (typeof input.archived !== "boolean") {
    throw new DomainError("VALIDATION", "archived must be a boolean.");
  }

  return withTx(async (client) => {
    const existing = await client.query<{
      id: number;
      slug: string;
      archived: boolean;
    }>(
      `SELECT id, slug, archived
       FROM products
       WHERE id = $1
       FOR UPDATE`,
      [input.productId],
    );

    const row = existing.rows[0];
    if (!row) {
      throw new DomainError("NOT_FOUND", "Product not found.");
    }

    if (row.archived !== input.archived) {
      await client.query(
        `UPDATE products
         SET archived = $2
         WHERE id = $1`,
        [input.productId, input.archived],
      );
    }

    await writeAudit(client, {
      entity: "product",
      entityId: input.productId,
      action: input.archived ? "ops_archive_product" : "ops_restore_product",
      actor: input.actor,
      details: {
        slug: row.slug,
        before: { archived: row.archived },
        after: { archived: input.archived },
      },
    });

    return { productId: row.id, archived: input.archived };
  });
}
