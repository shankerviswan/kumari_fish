import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { DomainError } from "../../../../server/errors";
import {
  addVariantToProduct,
  createProductWithVariants,
  setProductArchived,
  toggleComboActive,
  updateProductDetails,
  updateVariantStockAndPrice,
  type NewVariantInput,
} from "../../../../server/opsProducts";
import { requireStaffActor } from "../../../../server/staffAuth";

function requireFiniteNumber(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new DomainError("VALIDATION", `${field} must be a valid number.`);
  }
  return value;
}

function revalidateOpsAndStorefront() {
  revalidatePath("/[locale]", "layout");
  revalidatePath("/ops", "layout");
}

type OpsProductsRequestBody =
  | {
      action: "updateVariant";
      variantId?: number;
      pricePaise?: number;
      onHand?: number;
      active?: boolean;
    }
  | {
      action: "createProduct";
      slug?: string;
      categorySlug?: string;
      imagePath?: string;
      nameEn?: string;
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
      variants?: NewVariantInput[];
    }
  | {
      action: "updateProduct";
      productId?: number;
      categorySlug?: string;
      imagePath?: string;
      nameEn?: string;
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
    }
  | {
      action: "addVariant";
      productId?: number;
      sizeLabel?: string;
      pricePaise?: number;
      onHand?: number;
    }
  | {
      action: "updateCombo";
      comboId?: number;
      active?: boolean;
      pricePaise?: number;
    }
  | {
      action: "setProductArchived";
      productId?: number;
      archived?: boolean;
    };

function statusForDomainError(error: DomainError): number {
  switch (error.code) {
    case "VALIDATION":
      return 400;
    case "NOT_FOUND":
      return 404;
    case "STOCK":
    case "CONFLICT":
      return 409;
    default:
      return 400;
  }
}

export async function POST(request: Request) {
  let actor: string;
  try {
    actor = await requireStaffActor(request);
  } catch (error) {
    if (error instanceof DomainError && error.code === "AUTH") {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    throw error;
  }

  let body: OpsProductsRequestBody;
  try {
    body = (await request.json()) as OpsProductsRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  if (!body || typeof body !== "object" || !("action" in body)) {
    return NextResponse.json({ error: "action is required." }, { status: 400 });
  }

  try {
    switch (body.action) {
      case "updateVariant": {
        const variant = await updateVariantStockAndPrice({
          variantId: requireFiniteNumber(body.variantId, "variantId"),
          pricePaise: requireFiniteNumber(body.pricePaise, "pricePaise"),
          onHand: requireFiniteNumber(body.onHand, "onHand"),
          active: typeof body.active === "boolean" ? body.active : undefined,
          actor,
        });
        revalidateOpsAndStorefront();
        return NextResponse.json({ ok: true, variant });
      }
      case "createProduct": {
        const product = await createProductWithVariants({
          slug: String(body.slug ?? ""),
          categorySlug: String(body.categorySlug ?? ""),
          imagePath: String(body.imagePath ?? ""),
          nameEn: String(body.nameEn ?? ""),
          nameTa: body.nameTa,
          summaryEn: body.summaryEn,
          labelEn: body.labelEn,
          shelfLifeEn: body.shelfLifeEn,
          saltNoteEn: body.saltNoteEn,
          packingNotesEn: body.packingNotesEn,
          ingredientsEn: body.ingredientsEn,
          howToPrepareEn: body.howToPrepareEn,
          bonesEn: body.bonesEn,
          textureEn: body.textureEn,
          soakEn: body.soakEn,
          bestDishesEn: body.bestDishesEn,
          variants: Array.isArray(body.variants)
            ? body.variants.map((v) => ({
                sizeLabel: String(v?.sizeLabel ?? ""),
                pricePaise: requireFiniteNumber(v?.pricePaise, "pricePaise"),
                onHand: requireFiniteNumber(v?.onHand, "onHand"),
                taxRateBps:
                  v?.taxRateBps !== undefined
                    ? requireFiniteNumber(v.taxRateBps, "taxRateBps")
                    : undefined,
              }))
            : [],
          actor,
        });
        revalidateOpsAndStorefront();
        return NextResponse.json({ ok: true, product }, { status: 201 });
      }
      case "updateProduct": {
        const product = await updateProductDetails({
          productId: requireFiniteNumber(body.productId, "productId"),
          categorySlug: String(body.categorySlug ?? ""),
          imagePath: String(body.imagePath ?? ""),
          nameEn: String(body.nameEn ?? ""),
          nameTa: body.nameTa,
          summaryEn: body.summaryEn,
          labelEn: body.labelEn,
          shelfLifeEn: body.shelfLifeEn,
          saltNoteEn: body.saltNoteEn,
          packingNotesEn: body.packingNotesEn,
          ingredientsEn: body.ingredientsEn,
          howToPrepareEn: body.howToPrepareEn,
          bonesEn: body.bonesEn,
          textureEn: body.textureEn,
          soakEn: body.soakEn,
          bestDishesEn: body.bestDishesEn,
          actor,
        });
        revalidateOpsAndStorefront();
        return NextResponse.json({ ok: true, product });
      }
      case "addVariant": {
        const variant = await addVariantToProduct({
          productId: requireFiniteNumber(body.productId, "productId"),
          sizeLabel: String(body.sizeLabel ?? ""),
          pricePaise: requireFiniteNumber(body.pricePaise, "pricePaise"),
          onHand: requireFiniteNumber(body.onHand, "onHand"),
          actor,
        });
        revalidateOpsAndStorefront();
        return NextResponse.json({ ok: true, variant }, { status: 201 });
      }
      case "updateCombo": {
        if (typeof body.active !== "boolean") {
          throw new DomainError("VALIDATION", "active must be a boolean.");
        }
        const combo = await toggleComboActive({
          comboId: requireFiniteNumber(body.comboId, "comboId"),
          active: body.active,
          pricePaise: requireFiniteNumber(body.pricePaise, "pricePaise"),
          actor,
        });
        revalidateOpsAndStorefront();
        return NextResponse.json({ ok: true, combo });
      }
      case "setProductArchived": {
        if (typeof body.archived !== "boolean") {
          throw new DomainError("VALIDATION", "archived must be a boolean.");
        }
        const product = await setProductArchived({
          productId: requireFiniteNumber(body.productId, "productId"),
          archived: body.archived,
          actor,
        });
        revalidateOpsAndStorefront();
        return NextResponse.json({ ok: true, product });
      }
      default:
        return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
    }
  } catch (error) {
    if (error instanceof DomainError) {
      return NextResponse.json(
        { error: error.message },
        { status: statusForDomainError(error) },
      );
    }
    throw error;
  }
}
