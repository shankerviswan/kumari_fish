import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type pg from "pg";
import { DomainError } from "./errors";

export function newOrderToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function saveOrderToken(
  client: pg.PoolClient,
  orderId: number,
  token: string,
  expiresAt: Date,
): Promise<void> {
  await client.query(
    `INSERT INTO order_tokens (order_id, token_hash, expires_at) VALUES ($1, $2, $3)`,
    [orderId, hashToken(token), expiresAt],
  );
}

export type OrderStatusLine = {
  nameEn: string;
  nameTa: string | null;
  quantity: number;
  lineTotalPaise: number;
  sizeLabel: string | null;
};

/** "open" can still be paid, "ended" means the hold ran out, null means online payment does not apply. */
export type PaymentWindow = "open" | "ended" | null;

export function paymentWindowFor(
  order: { status: string; channel: string | null; hold_until: Date | null; gateway_order_id: string | null },
  now: Date,
): PaymentWindow {
  if (order.status !== "PendingPayment" || order.channel !== "online") return null;
  if (!order.hold_until || order.hold_until <= now) return "ended";
  return order.gateway_order_id ? "open" : null;
}

export type OrderStatusPayload = {
  orderId: number;
  status: string;
  paymentStatus: string;
  /** True while a payment captured after the order ended is still waiting for the shop's review. */
  latePaidCancel: boolean;
  paymentWindow: PaymentWindow;
  holdUntil: Date | null;
  totalPaise: number;
  deliveryPaise: number;
  expiresAt: Date;
  customerName: string | null;
  phone: string | null;
  channel: string | null;
  /** Orders do not store the chosen PIN. */
  pin: null;
  /** Orders do not store the chosen locality. */
  locality: null;
  deliveryMode: "local" | "courier";
  deliveryPin: string | null;
  deliveryLocality: string | null;
  deliveryCity: string | null;
  deliveryState: string | null;
  streetAddress: string | null;
  landmark: string | null;
  packingNote: string | null;
  trackingPartner: string | null;
  trackingNumber: string | null;
  slotName: string | null;
  lines: OrderStatusLine[];
};

export async function readOrderByToken(token: string, now = new Date()): Promise<OrderStatusPayload> {
  const { getPool } = await import("./db");
  // needs_review alone also covers mismatched captures, and a later mismatch overwrites review_reason.
  // The late_capture audit row identifies the late payment. An order that was ever confirmed is excluded.
  const result = await getPool().query<{
    order_id: number;
    status: string;
    payment_status: string;
    late_paid_cancel: boolean;
    total_paise: number;
    delivery_paise: number;
    expires_at: Date;
    customer_name: string | null;
    phone: string | null;
    channel: string | null;
    delivery_mode: "local" | "courier";
    delivery_pin: string | null;
    delivery_locality: string | null;
    delivery_city: string | null;
    delivery_state: string | null;
    street_address: string | null;
    landmark: string | null;
    packing_note: string | null;
    tracking_partner: string | null;
    tracking_number: string | null;
    slot_name: string | null;
    hold_until: Date | null;
    gateway_order_id: string | null;
  }>(
    `SELECT t.order_id, t.expires_at, o.status, o.payment_status, o.total_paise, o.delivery_paise,
            o.customer_name, o.phone, o.channel, o.hold_until, o.gateway_order_id,
            o.delivery_mode, o.delivery_pin, o.delivery_locality, o.delivery_city, o.delivery_state,
            o.street_address, o.landmark, o.packing_note, o.tracking_partner, o.tracking_number,
            s.name AS slot_name,
            (o.status = 'Cancelled' AND o.channel = 'online' AND o.payment_status = 'Paid' AND o.needs_review
              AND EXISTS (
                SELECT 1 FROM audit_log a
                WHERE a.entity = 'payment' AND a.entity_id = o.id::text AND a.action = 'late_capture'
              )
              AND NOT EXISTS (
                SELECT 1 FROM order_status_events e WHERE e.order_id = o.id AND e.to_status = 'Confirmed'
              )) AS late_paid_cancel
     FROM order_tokens t
     JOIN orders o ON o.id = t.order_id
     LEFT JOIN slots s ON s.id = o.slot_id
     WHERE t.token_hash = $1`,
    [hashToken(token)],
  );
  const row = result.rows[0];
  if (!row) {
    throw new DomainError("LINK", "This order link is not valid.");
  }
  if (row.expires_at <= now) {
    throw new DomainError("LINK", "This order link has expired.");
  }
  const lines = await getPool().query<{
    name_en: string;
    name_ta: string | null;
    quantity: number;
    unit_price_paise: number;
    discount_paise: number;
    size_label: string | null;
  }>(
    `SELECT l.name_en, l.name_ta, l.quantity, l.unit_price_paise, l.discount_paise,
            COALESCE(l.size_label, v.size_label) AS size_label
     FROM order_lines l
     LEFT JOIN variants v ON v.id = l.variant_id
     WHERE l.order_id = $1
     ORDER BY l.id`,
    [row.order_id],
  );
  return {
    orderId: row.order_id,
    status: row.status,
    paymentStatus: row.payment_status,
    latePaidCancel: row.late_paid_cancel,
    paymentWindow: paymentWindowFor(row, now),
    // Older COD orders may still have a hold deadline saved. COD orders no longer expire.
    holdUntil: row.channel === "online" ? row.hold_until : null,
    totalPaise: row.total_paise,
    deliveryPaise: row.delivery_paise,
    expiresAt: row.expires_at,
    customerName: row.customer_name,
    phone: row.phone,
    channel: row.channel,
    pin: null,
    locality: null,
    deliveryMode: row.delivery_mode,
    deliveryPin: row.delivery_pin,
    deliveryLocality: row.delivery_locality,
    deliveryCity: row.delivery_city,
    deliveryState: row.delivery_state,
    streetAddress: row.street_address,
    landmark: row.landmark,
    packingNote: row.packing_note,
    trackingPartner: row.tracking_partner,
    trackingNumber: row.tracking_number,
    slotName: row.slot_name,
    lines: lines.rows.map((line) => ({
      nameEn: line.name_en,
      nameTa: line.name_ta,
      quantity: line.quantity,
      // Prices are tax-inclusive. Tax on the line is not added again.
      lineTotalPaise: line.unit_price_paise * line.quantity - line.discount_paise,
      sizeLabel: line.size_label,
    })),
  };
}

export function tokensMatch(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
