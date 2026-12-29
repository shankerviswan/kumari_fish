import { createHmac, timingSafeEqual } from "node:crypto";
import { DomainError } from "./errors";

export function checkoutSignature(orderId: string, paymentId: string, secret: string): string {
  return createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
}

export function verifyCheckoutSignature(input: {
  orderId: string;
  paymentId: string;
  signature: string;
  secret: string;
}): boolean {
  const expected = checkoutSignature(input.orderId, input.paymentId, input.secret);
  return hexEqual(expected, input.signature);
}

export function webhookSignature(rawBody: string, secret: string): string {
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}

export function assertWebhookSignature(rawBody: string, signature: string, secret: string): void {
  const expected = webhookSignature(rawBody, secret);
  if (!hexEqual(expected, signature)) {
    throw new DomainError("SIGNATURE", "Webhook signature does not match.");
  }
}

function hexEqual(expected: string, actual: string): boolean {
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(actual, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function createRazorpayOrder(amountPaise: number, receipt: string): Promise<{ id: string; amount: number }> {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new DomainError(
      "RAZORPAY_CREDENTIALS_MISSING",
      "Razorpay test key id and secret are not set.",
    );
  }
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new DomainError("RAZORPAY", `Razorpay order create failed with HTTP ${response.status}.`);
  }
  const body = (await response.json()) as { id?: string; amount: number };
  if (!body.id) throw new DomainError("RAZORPAY", "Razorpay order create returned no order id.");
  return { id: body.id, amount: body.amount };
}

export function browserPaymentReturn(): { confirmed: false; message: string } {
  return {
    confirmed: false,
    message: "Payment is confirmed only by the signed webhook.",
  };
}
