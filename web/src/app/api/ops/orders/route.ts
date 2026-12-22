import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { DomainError } from "../../../../server/errors";
import {
  reissueOrderLink,
  releaseAllExpiredHolds,
  resolveOrderReview,
  updateOrderTracking,
} from "../../../../server/opsOrders";
import { requireStaffActor } from "../../../../server/staffAuth";

type OpsOrdersBody =
  | {
      action: "resolveReview";
      orderId?: unknown;
      markRefunded?: unknown;
      note?: unknown;
    }
  | {
      action: "reissueLink";
      orderId?: unknown;
    }
  | {
      action: "updateTracking";
      orderId?: unknown;
      trackingPartner?: unknown;
      trackingNumber?: unknown;
    }
  | {
      action: "releaseExpiredHolds";
    };

function parsePositiveInt(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    return null;
  }
  return value;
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

  let body: OpsOrdersBody;
  try {
    body = (await request.json()) as OpsOrdersBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  try {
    if (body.action === "resolveReview") {
      const orderId = parsePositiveInt(body.orderId);
      if (!orderId) {
        return NextResponse.json({ error: "Valid orderId is required." }, { status: 400 });
      }
      const markRefunded = body.markRefunded === true;
      const note = typeof body.note === "string" ? body.note : undefined;
      const result = await resolveOrderReview({
        orderId,
        actor,
        markRefunded,
        note,
      });
      revalidatePath("/[locale]", "layout");
      revalidatePath("/ops", "layout");
      return NextResponse.json({ ok: true, ...result });
    }

    if (body.action === "reissueLink") {
      const orderId = parsePositiveInt(body.orderId);
      if (!orderId) {
        return NextResponse.json({ error: "Valid orderId is required." }, { status: 400 });
      }
      const result = await reissueOrderLink({ orderId, actor });
      return NextResponse.json({ ok: true, ...result });
    }

    if (body.action === "updateTracking") {
      const orderId = parsePositiveInt(body.orderId);
      if (!orderId) {
        return NextResponse.json({ error: "Valid orderId is required." }, { status: 400 });
      }
      const trackingPartner =
        typeof body.trackingPartner === "string" ? body.trackingPartner : null;
      const trackingNumber =
        typeof body.trackingNumber === "string" ? body.trackingNumber : null;
      const result = await updateOrderTracking({
        orderId,
        actor,
        trackingPartner,
        trackingNumber,
      });
      revalidatePath("/[locale]", "layout");
      revalidatePath("/ops", "layout");
      return NextResponse.json({ ok: true, ...result });
    }

    if (body.action === "releaseExpiredHolds") {
      const result = await releaseAllExpiredHolds();
      if (result.totalReleased > 0) {
        revalidatePath("/[locale]", "layout");
        revalidatePath("/ops", "layout");
      }
      return NextResponse.json({ ok: true, ...result });
    }

    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    if (error instanceof DomainError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    throw error;
  }
}
