import { NextResponse } from "next/server"
import { DomainError } from "@/server/errors"
import { handleWebhook } from "@/server/payments"

export async function POST(request: Request) {
  const rawBody = await request.text()
  const signature = request.headers.get("x-razorpay-signature") ?? ""
  const eventId = request.headers.get("x-razorpay-event-id") ?? ""
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET

  if (!secret) {
    return NextResponse.json(
      { code: "WEBHOOK_SECRET_MISSING", message: "Razorpay webhook secret is not configured." },
      { status: 503 },
    )
  }

  try {
    const result = await handleWebhook(rawBody, signature, eventId, secret)
    return NextResponse.json(result, { status: 200 })
  } catch (error) {
    if (error instanceof DomainError) {
      return NextResponse.json({ code: error.code, message: error.message }, { status: 400 })
    }
    throw error
  }
}
