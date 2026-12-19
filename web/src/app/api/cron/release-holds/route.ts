import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { releaseAllExpiredHolds } from "../../../../server/opsOrders";

function secretsMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function readCronSecret(request: Request): string {
  const auth = request.headers.get("authorization");
  if (auth && auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return request.headers.get("x-cron-secret")?.trim() ?? "";
}

export async function POST(request: Request) {
  const expected = process.env.CRON_SECRET?.trim() ?? "";
  if (!expected) {
    return NextResponse.json(
      { error: "CRON_SECRET is not configured on the server." },
      { status: 503 },
    );
  }

  const provided = readCronSecret(request);
  if (!provided || !secretsMatch(provided, expected)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const result = await releaseAllExpiredHolds();
  if (result.totalReleased > 0) {
    revalidatePath("/[locale]", "layout");
    revalidatePath("/ops", "layout");
  }

  return NextResponse.json({ ok: true, ...result });
}
