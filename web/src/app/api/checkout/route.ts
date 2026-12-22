import { NextResponse } from "next/server"
import { checkout, type CartLine } from "@/server/checkout"
import { DomainError } from "@/server/errors"
import { attachGatewayOrder } from "@/server/payments"
import { createRazorpayOrder } from "@/server/razorpay"

type Body = {
  lines?: CartLine[]
  phone?: string
  customerName?: string
  deliveryMode?: "local" | "courier"
  locality?: string
  city?: string
  state?: string
  pin?: string
  streetAddress?: string
  landmark?: string
  packingNote?: string
  slotId?: number
  paymentMode?: "COD" | "ONLINE"
}

export async function POST(request: Request) {
  const body = (await request.json()) as Body
  const lines = Array.isArray(body.lines) ? body.lines : []
  const deliveryMode = body.deliveryMode === "courier" ? "courier" : "local"
  const paymentMode = body.paymentMode === "ONLINE" ? "ONLINE" : "COD"
  const slotId = body.slotId !== undefined && body.slotId !== null ? Number(body.slotId) : undefined
  try {
    if (paymentMode === "ONLINE") {
      const keyId = process.env.RAZORPAY_KEY_ID
      const keySecret = process.env.RAZORPAY_KEY_SECRET
      if (!keyId || !keySecret) {
        throw new DomainError(
          "RAZORPAY_CREDENTIALS_MISSING",
          "Razorpay key id and secret are not set.",
        )
      }

      const order = await checkout({
        lines,
        phone: body.phone ?? "",
        customerName: body.customerName ?? "",
        deliveryMode,
        locality: body.locality,
        city: body.city,
        state: body.state,
        pin: body.pin ?? "",
        streetAddress: body.streetAddress ?? "",
        landmark: body.landmark,
        packingNote: body.packingNote,
        slotId,
        channel: "online",
      })

      const rzp = await createRazorpayOrder(order.totalPaise, `KF-${order.orderId}`)
      await attachGatewayOrder(order.orderId, rzp.id)

      return NextResponse.json(
        {
          ...order,
          razorpay: {
            keyId,
            orderId: rzp.id,
            amountPaise: rzp.amount,
          },
        },
        { status: 201 },
      )
    }

    const result = await checkout({
      lines,
      phone: body.phone ?? "",
      customerName: body.customerName ?? "",
      deliveryMode,
      locality: body.locality,
      city: body.city,
      state: body.state,
      pin: body.pin ?? "",
      streetAddress: body.streetAddress ?? "",
      landmark: body.landmark,
      packingNote: body.packingNote,
      slotId,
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
      return NextResponse.json({ code: error.code, message: error.message }, { status: 400 })
    }
    throw error
  }
}
