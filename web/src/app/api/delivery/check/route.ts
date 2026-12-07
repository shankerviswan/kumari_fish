import { NextResponse } from "next/server"
import { localitiesForPin } from "@/server/catalogue"

export async function GET(request: Request) {
  const pin = new URL(request.url).searchParams.get("pin") ?? ""
  if (!/^\d{6}$/.test(pin)) {
    return NextResponse.json({ localities: [] })
  }
  return NextResponse.json({ localities: await localitiesForPin(pin) })
}
