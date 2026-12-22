import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { DomainError } from "@/server/errors";
import {
  addLocality,
  createSlot,
  createZone,
  deleteLocality,
  updateShopSettings,
  updateSlot,
  updateZone,
} from "@/server/opsSettings";
import { requireStaffActor } from "@/server/staffAuth";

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

type SettingsActionBody =
  |     {
      action: "updateShop";
      brandName?: string;
      address?: string;
      orderHours?: string;
      phoneDisplay?: string;
      whatsappE164?: string;
      fssai?: string;
      onlinePaymentsEnabled?: boolean;
      courierEnabled?: boolean;
      courierChargePaise?: number;
      courierFreeAbovePaise?: number;
      courierEtaText?: string;
    }
  | {
      action: "createZone";
      name?: string;
      chargePaise?: number;
      freeAbovePaise?: number;
    }
  | {
      action: "updateZone";
      zoneId?: number;
      name?: string;
      chargePaise?: number;
      freeAbovePaise?: number;
    }
  | {
      action: "addLocality";
      zoneId?: number;
      pin?: string;
      locality?: string;
    }
  | {
      action: "deleteLocality";
      localityId?: number;
    }
  | {
      action: "createSlot";
      name?: string;
      deliveryDate?: string;
      cutoffAt?: string;
      capacity?: number;
    }
  | {
      action: "updateSlot";
      slotId?: number;
      active?: boolean;
      capacity?: number;
      cutoffAt?: string;
    };

function statusForDomainError(code: string): number {
  switch (code) {
    case "AUTH":
      return 401;
    case "CONFLICT":
      return 409;
    case "NOT_FOUND":
      return 404;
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

  let body: SettingsActionBody;
  try {
    body = (await request.json()) as SettingsActionBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body || typeof body !== "object" || !("action" in body)) {
    return NextResponse.json({ error: "action is required." }, { status: 400 });
  }

  try {
    switch (body.action) {
      case "updateShop": {
        if (
          body.onlinePaymentsEnabled !== undefined &&
          typeof body.onlinePaymentsEnabled !== "boolean"
        ) {
          throw new DomainError("VALIDATION", "onlinePaymentsEnabled must be a boolean.");
        }
        if (
          body.courierEnabled !== undefined &&
          typeof body.courierEnabled !== "boolean"
        ) {
          throw new DomainError("VALIDATION", "courierEnabled must be a boolean.");
        }
        const shop = await updateShopSettings(
          {
            brandName: String(body.brandName ?? ""),
            address: String(body.address ?? ""),
            orderHours: String(body.orderHours ?? ""),
            phoneDisplay: String(body.phoneDisplay ?? ""),
            whatsappE164: String(body.whatsappE164 ?? ""),
            fssai: String(body.fssai ?? ""),
            onlinePaymentsEnabled: body.onlinePaymentsEnabled,
            courierEnabled: body.courierEnabled,
            courierChargePaise:
              body.courierChargePaise !== undefined
                ? requireFiniteNumber(body.courierChargePaise, "courierChargePaise")
                : undefined,
            courierFreeAbovePaise:
              body.courierFreeAbovePaise !== undefined
                ? requireFiniteNumber(body.courierFreeAbovePaise, "courierFreeAbovePaise")
                : undefined,
            courierEtaText:
              body.courierEtaText !== undefined ? String(body.courierEtaText) : undefined,
          },
          actor,
        );
        revalidateOpsAndStorefront();
        return NextResponse.json({ ok: true, shop });
      }

      case "createZone": {
        const zone = await createZone(
          {
            name: String(body.name ?? ""),
            chargePaise: requireFiniteNumber(body.chargePaise, "chargePaise"),
            freeAbovePaise: requireFiniteNumber(body.freeAbovePaise, "freeAbovePaise"),
          },
          actor,
        );
        revalidateOpsAndStorefront();
        return NextResponse.json({ ok: true, zone }, { status: 201 });
      }

      case "updateZone": {
        const zone = await updateZone(
          {
            zoneId: requireFiniteNumber(body.zoneId, "zoneId"),
            name: String(body.name ?? ""),
            chargePaise: requireFiniteNumber(body.chargePaise, "chargePaise"),
            freeAbovePaise: requireFiniteNumber(body.freeAbovePaise, "freeAbovePaise"),
          },
          actor,
        );
        revalidateOpsAndStorefront();
        return NextResponse.json({ ok: true, zone });
      }

      case "addLocality": {
        const result = await addLocality(
          {
            zoneId: requireFiniteNumber(body.zoneId, "zoneId"),
            pin: String(body.pin ?? ""),
            locality: String(body.locality ?? ""),
          },
          actor,
        );
        revalidateOpsAndStorefront();
        return NextResponse.json({ ok: true, ...result });
      }

      case "deleteLocality": {
        const result = await deleteLocality(
          { localityId: requireFiniteNumber(body.localityId, "localityId") },
          actor,
        );
        revalidateOpsAndStorefront();
        return NextResponse.json({ ok: true, ...result });
      }

      case "createSlot": {
        const slot = await createSlot(
          {
            name: String(body.name ?? ""),
            deliveryDate: body.deliveryDate ? String(body.deliveryDate) : undefined,
            cutoffAt: String(body.cutoffAt ?? ""),
            capacity: requireFiniteNumber(body.capacity, "capacity"),
          },
          actor,
        );
        revalidateOpsAndStorefront();
        return NextResponse.json({ ok: true, slot });
      }

      case "updateSlot": {
        if (body.active !== undefined && typeof body.active !== "boolean") {
          throw new DomainError("VALIDATION", "active must be a boolean.");
        }
        const slot = await updateSlot(
          {
            slotId: requireFiniteNumber(body.slotId, "slotId"),
            active: body.active,
            capacity:
              body.capacity !== undefined
                ? requireFiniteNumber(body.capacity, "capacity")
                : undefined,
            cutoffAt: body.cutoffAt !== undefined ? String(body.cutoffAt) : undefined,
          },
          actor,
        );
        revalidateOpsAndStorefront();
        return NextResponse.json({ ok: true, slot });
      }

      default:
        return NextResponse.json({ error: "Unsupported settings action." }, { status: 400 });
    }
  } catch (error) {
    if (error instanceof DomainError) {
      return NextResponse.json(
        { error: error.message },
        { status: statusForDomainError(error.code) },
      );
    }
    throw error;
  }
}
