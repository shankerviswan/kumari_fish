import { NextResponse } from "next/server"
import { deliveryCovers, localitiesForPin } from "@/server/catalogue"

export async function GET(request: Request) {
  const url = new URL(request.url)
  const pin = url.searchParams.get("pin") ?? ""
  const locality = url.searchParams.get("locality") ?? ""
  if (!/^\d{6}$/.test(pin)) {
    return NextResponse.json({ localities: [], covered: false })
  }
  const localities = await localitiesForPin(pin)
  if (!locality.trim()) return NextResponse.json({ localities })
  return NextResponse.json({ localities, covered: await deliveryCovers(locality, pin) })
}
