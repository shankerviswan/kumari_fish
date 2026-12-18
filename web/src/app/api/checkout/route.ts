import { NextResponse } from "next/server"
import { checkout, type CartLine } from "@/server/checkout"
import { DomainError } from "@/server/errors"

type Body = {
  lines?: CartLine[]
  phone?: string
  customerName?: string
  locality?: string
  pin?: string
  streetAddress?: string
  landmark?: string
  slotId?: number
}

export async function POST(request: Request) {
  const body = (await request.json()) as Body
  const lines = Array.isArray(body.lines) ? body.lines : []
  try {
    const result = await checkout({
      lines,
      phone: body.phone ?? "",
      customerName: body.customerName ?? "",
      locality: body.locality ?? "",
      pin: body.pin ?? "",
      streetAddress: body.streetAddress ?? "",
      landmark: body.landmark,
      slotId: Number(body.slotId),
      channel: "cod",
    })
    return NextResponse.json({
      orderId: result.orderId,
      status: result.status,
      totalPaise: result.totalPaise,
      token: result.token,
    })
  } catch (error) {
    if (error instanceof DomainError) {
      return NextResponse.json({ message: error.message }, { status: 400 })
    }
    throw error
  }
}
