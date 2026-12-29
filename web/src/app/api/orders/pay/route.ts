import { NextResponse } from "next/server"
import { DomainError } from "@/server/errors"
import { readPayableOrder } from "@/server/payments"

export async function POST(request: Request) {
  // Only the private link token is read. The order id and amount always come from the saved order.
  const body = (await request.json().catch(() => null)) as { token?: unknown } | null
  const token = typeof body?.token === "string" ? body.token : ""
  try {
    const payable = await readPayableOrder(token)
    const keyId = process.env.RAZORPAY_KEY_ID
    if (!keyId) {
      throw new DomainError("PAYMENTS", "Online payment is not available right now. Please contact the shop.")
    }
    return NextResponse.json({ keyId, ...payable })
  } catch (error) {
    if (error instanceof DomainError) {
      return NextResponse.json({ code: error.code, message: error.message }, { status: 400 })
    }
    throw error
  }
}
