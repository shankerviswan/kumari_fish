import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { withTx } from "../../../../server/db";
import { DomainError } from "../../../../server/errors";
import { requireStaffActor } from "../../../../server/staffAuth";
import { transitionOrder } from "../../../../server/transitions";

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

  const body = (await request.json()) as {
    orderId?: number;
    to?: string;
    reason?: string;
    disposition?: "resaleable" | "damaged" | "hold";
  };
  if (
    typeof body.orderId !== "number" ||
    !Number.isInteger(body.orderId) ||
    body.orderId <= 0 ||
    typeof body.to !== "string" ||
    !body.to.trim()
  ) {
    return NextResponse.json({ error: "orderId and to are required." }, { status: 400 });
  }
  try {
    await withTx((client) =>
      transitionOrder(client, {
        orderId: body.orderId as number,
        to: body.to as string,
        actor,
        reason: body.reason ?? "owner transition",
        disposition: body.disposition,
      }),
    );
    revalidatePath("/[locale]", "layout");
    revalidatePath("/ops", "layout");
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof DomainError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    throw error;
  }
}
