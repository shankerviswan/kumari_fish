import { NextResponse } from "next/server"
import { deliveryCovers, localitiesForPin, readCourierSettings } from "@/server/catalogue"

const INDIAN_PIN_RE = /^[1-9][0-9]{5}$/

export async function GET(request: Request) {
  const url = new URL(request.url)
  const pin = (url.searchParams.get("pin") ?? "").trim()
  const locality = url.searchParams.get("locality") ?? ""
  const courier = await readCourierSettings()

  if (!INDIAN_PIN_RE.test(pin)) {
    return NextResponse.json({
      localities: [],
      covered: false,
      courierAvailable: false,
      ...courier,
    })
  }

  const localities = await localitiesForPin(pin)
  const courierAvailable = courier.courierEnabled

  if (!locality.trim()) {
    return NextResponse.json({
      localities,
      courierAvailable,
      ...courier,
    })
  }

  return NextResponse.json({
    localities,
    covered: await deliveryCovers(locality, pin),
    courierAvailable,
    ...courier,
  })
}
