import { getPool } from "./db";

export type OpsOrderLine = {
  id: number;
  nameEn: string;
  nameTa: string | null;
  sizeLabel: string | null;
  quantity: number;
  unitPricePaise: number;
  discountPaise: number;
  lineTotalPaise: number;
};

export type OpsOrder = {
  id: number;
  status: string;
  paymentMode: string;
  paymentStatus: string;
  customerName: string;
  phone: string;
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
  subtotalPaise: number;
  discountPaise: number;
  deliveryChargePaise: number;
  totalPaise: number;
  needsReview: boolean;
  reviewReason: string | null;
  unrefundedExtraCapturesCount: number;
  unrefundedExtraCapturesPaise: number;
  gatewayOrderId: string | null;
  holdUntil: string | null;
  createdAt: string;
  slotName: string | null;
  lines: OpsOrderLine[];
};

export type LowStockVariant = {
  variantId: number;
  productId: number;
  productName: string;
  sizeLabel: string;
  sellable: number;
  onHand: number;
  reserved: number;
  committed: number;
};

export type OpsRecentOrder = {
  id: number;
  status: string;
  paymentMode: string;
  paymentStatus: string;
  customerName: string;
  deliveryLocality: string | null;
  deliveryPin: string | null;
  totalPaise: number;
  createdAt: string;
  needsReview: boolean;
};

export type OpsOverview = {
  pendingConfirmation: number;
  pendingPayment: number;
  confirmed: number;
  packed: number;
  outForDelivery: number;
  failedDelivery: number;
  deliveredToday: number;
  needsReview: number;
  ordersToday: number;
  revenueTodayPaise: number;
  lowStock: LowStockVariant[];
  recentOrders: OpsRecentOrder[];
};

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export async function readOpsOverview(): Promise<OpsOverview> {
  const pool = getPool();

  const [countsResult, lowStockResult, recentResult] = await Promise.all([
    pool.query<{
      pending_confirmation: number;
      pending_payment: number;
      confirmed: number;
      packed: number;
      out_for_delivery: number;
      failed_delivery: number;
      delivered_today: number;
      needs_review: number;
      orders_today: number;
      revenue_today_paise: number;
    }>(
      `SELECT
        COUNT(*) FILTER (WHERE status = 'AwaitingConfirmation') AS pending_confirmation,
        COUNT(*) FILTER (WHERE status = 'PendingPayment') AS pending_payment,
        COUNT(*) FILTER (WHERE status = 'Confirmed') AS confirmed,
        COUNT(*) FILTER (WHERE status = 'Packed') AS packed,
        COUNT(*) FILTER (WHERE status = 'OutForDelivery') AS out_for_delivery,
        COUNT(*) FILTER (WHERE status = 'FailedDelivery') AS failed_delivery,
        COUNT(*) FILTER (
          WHERE status = 'Delivered'
            AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = (now() AT TIME ZONE 'Asia/Kolkata')::date
        ) AS delivered_today,
        COUNT(*) FILTER (WHERE needs_review = true) AS needs_review,
        COUNT(*) FILTER (
          WHERE status NOT IN ('Cancelled', 'PendingPayment')
            AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = (now() AT TIME ZONE 'Asia/Kolkata')::date
        ) AS orders_today,
        COALESCE(
          SUM(total_paise) FILTER (
            WHERE status NOT IN ('Cancelled', 'PendingPayment')
              AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = (now() AT TIME ZONE 'Asia/Kolkata')::date
          ),
          0
        ) AS revenue_today_paise
      FROM orders`,
    ),
    pool.query<{
      variant_id: number;
      product_id: number;
      product_name: string;
      size_label: string;
      on_hand: number;
      reserved: number;
      committed: number;
      sellable: number;
    }>(
      `SELECT
        v.id AS variant_id,
        v.product_id,
        COALESCE(pt.name, p.slug) AS product_name,
        v.size_label,
        v.on_hand,
        v.reserved,
        v.committed,
        (v.on_hand - v.reserved - v.committed) AS sellable
      FROM variants v
      JOIN products p ON p.id = v.product_id
      LEFT JOIN product_translations pt ON pt.product_id = p.id AND pt.locale = 'en'
      WHERE p.archived = false
        AND (v.on_hand - v.reserved - v.committed) <= 5
      ORDER BY (v.on_hand - v.reserved - v.committed) ASC, p.id ASC, v.id ASC
      LIMIT 8`,
    ),
    pool.query<{
      id: number;
      status: string;
      payment_mode: string;
      payment_status: string;
      customer_name: string;
      delivery_locality: string | null;
      delivery_pin: string | null;
      total_paise: number;
      created_at: Date | string;
      needs_review: boolean;
    }>(
      `SELECT
        id,
        status,
        channel AS payment_mode,
        payment_status,
        customer_name,
        delivery_locality,
        delivery_pin,
        total_paise,
        created_at,
        needs_review
      FROM orders
      ORDER BY created_at DESC, id DESC
      LIMIT 6`,
    ),
  ]);

  const counts = countsResult.rows[0];

  return {
    pendingConfirmation: counts?.pending_confirmation ?? 0,
    pendingPayment: counts?.pending_payment ?? 0,
    confirmed: counts?.confirmed ?? 0,
    packed: counts?.packed ?? 0,
    outForDelivery: counts?.out_for_delivery ?? 0,
    failedDelivery: counts?.failed_delivery ?? 0,
    deliveredToday: counts?.delivered_today ?? 0,
    needsReview: counts?.needs_review ?? 0,
    ordersToday: counts?.orders_today ?? 0,
    revenueTodayPaise: counts?.revenue_today_paise ?? 0,
    lowStock: lowStockResult.rows.map((row) => ({
      variantId: row.variant_id,
      productId: row.product_id,
      productName: row.product_name,
      sizeLabel: row.size_label,
      sellable: row.sellable,
      onHand: row.on_hand,
      reserved: row.reserved,
      committed: row.committed,
    })),
    recentOrders: recentResult.rows.map((row) => ({
      id: row.id,
      status: row.status,
      paymentMode: row.payment_mode,
      paymentStatus: row.payment_status,
      customerName: row.customer_name,
      deliveryLocality: row.delivery_locality,
      deliveryPin: row.delivery_pin,
      totalPaise: row.total_paise,
      createdAt: toIsoString(row.created_at),
      needsReview: row.needs_review,
    })),
  };
}

export async function listOpsOrders(limit = 100): Promise<OpsOrder[]> {
  const pool = getPool();

  // Always include active and flagged orders alongside the latest completed orders
  // so high-volume history never silently truncates actionable dispatch work.
  const ordersResult = await pool.query<{
    id: number;
    status: string;
    payment_mode: string;
    payment_status: string;
    customer_name: string;
    phone: string;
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
    subtotal_paise: number;
    discount_paise: number;
    delivery_charge_paise: number;
    total_paise: number;
    needs_review: boolean;
    review_reason: string | null;
    gateway_order_id: string | null;
    hold_until: Date | string | null;
    created_at: Date | string;
    slot_name: string | null;
  }>(
    `WITH selected_orders AS (
      SELECT o.*
      FROM orders o
      WHERE o.status NOT IN ('Delivered', 'Cancelled')
         OR o.needs_review = true
         OR EXISTS (
           SELECT 1 FROM extra_captures ec
           WHERE ec.order_id = o.id AND ec.needs_refund = true
         )
      UNION ALL
      (
        SELECT o.*
        FROM orders o
        WHERE o.status IN ('Delivered', 'Cancelled')
          AND o.needs_review IS NOT TRUE
          AND NOT EXISTS (
            SELECT 1 FROM extra_captures ec
            WHERE ec.order_id = o.id AND ec.needs_refund = true
          )
        ORDER BY o.created_at DESC, o.id DESC
        LIMIT $1
      )
    )
    SELECT
      o.id,
      o.status,
      o.channel AS payment_mode,
      o.payment_status,
      o.customer_name,
      o.phone,
      o.delivery_mode,
      o.delivery_pin,
      o.delivery_locality,
      o.delivery_city,
      o.delivery_state,
      o.street_address,
      o.landmark,
      o.packing_note,
      o.tracking_partner,
      o.tracking_number,
      o.items_paise AS subtotal_paise,
      o.discount_paise,
      o.delivery_paise AS delivery_charge_paise,
      o.total_paise,
      o.needs_review,
      o.review_reason,
      o.gateway_order_id,
      o.hold_until,
      o.created_at,
      s.name AS slot_name
    FROM selected_orders o
    LEFT JOIN slots s ON s.id = o.slot_id
    ORDER BY o.created_at DESC, o.id DESC`,
    [limit],
  );

  if (ordersResult.rows.length === 0) {
    return [];
  }

  const orderIds = ordersResult.rows.map((row) => row.id);
  const [linesResult, extraCapturesResult] = await Promise.all([
    pool.query<{
      id: number;
      order_id: number;
      name_en: string;
      name_ta: string | null;
      size_label: string | null;
      quantity: number;
      unit_price_paise: number;
      discount_paise: number;
    }>(
      `SELECT
        l.id,
        l.order_id,
        l.name_en,
        l.name_ta,
        COALESCE(l.size_label, v.size_label) AS size_label,
        l.quantity,
        l.unit_price_paise,
        l.discount_paise
      FROM order_lines l
      LEFT JOIN variants v ON v.id = l.variant_id
      WHERE l.order_id = ANY($1::bigint[])
      ORDER BY l.order_id, l.id`,
      [orderIds],
    ),
    pool.query<{
      order_id: number;
      count: number;
      total_paise: number;
    }>(
      `SELECT
        order_id,
        COUNT(*)::int AS count,
        COALESCE(SUM(amount_paise), 0)::bigint AS total_paise
      FROM extra_captures
      WHERE order_id = ANY($1::bigint[]) AND needs_refund = true
      GROUP BY order_id`,
      [orderIds],
    ),
  ]);

  const extrasByOrderId = new Map<number, { count: number; totalPaise: number }>();
  for (const row of extraCapturesResult.rows) {
    extrasByOrderId.set(row.order_id, {
      count: Number(row.count),
      totalPaise: Number(row.total_paise),
    });
  }

  const linesByOrderId = new Map<number, OpsOrderLine[]>();
  for (const line of linesResult.rows) {
    const existing = linesByOrderId.get(line.order_id) ?? [];
    existing.push({
      id: line.id,
      nameEn: line.name_en,
      nameTa: line.name_ta,
      sizeLabel: line.size_label,
      quantity: line.quantity,
      unitPricePaise: line.unit_price_paise,
      discountPaise: line.discount_paise,
      // Prices are tax-inclusive. Tax on the line is not added again.
      lineTotalPaise: line.unit_price_paise * line.quantity - line.discount_paise,
    });
    linesByOrderId.set(line.order_id, existing);
  }

  return ordersResult.rows.map((row) => {
    const extras = extrasByOrderId.get(row.id);
    return {
      id: row.id,
      status: row.status,
      paymentMode: row.payment_mode,
      paymentStatus: row.payment_status,
      customerName: row.customer_name,
      phone: row.phone,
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
      subtotalPaise: row.subtotal_paise,
      discountPaise: row.discount_paise,
      deliveryChargePaise: row.delivery_charge_paise,
      totalPaise: row.total_paise,
      needsReview: row.needs_review,
      reviewReason: row.review_reason,
      unrefundedExtraCapturesCount: extras?.count ?? 0,
      unrefundedExtraCapturesPaise: extras?.totalPaise ?? 0,
      gatewayOrderId: row.gateway_order_id,
      // Older COD orders may still have a hold deadline saved. COD orders no longer expire.
      holdUntil: row.hold_until && row.payment_mode === "online" ? toIsoString(row.hold_until) : null,
      createdAt: toIsoString(row.created_at),
      slotName: row.slot_name,
      lines: linesByOrderId.get(row.id) ?? [],
    };
  });
}

export async function countExpiredHolds(now = new Date()): Promise<number> {
  const pool = getPool();
  const result = await pool.query<{ count: number }>(
    `SELECT COUNT(*)::int AS count
     FROM orders
     WHERE status = 'PendingPayment' AND hold_kind = 'online' AND hold_until <= $1`,
    [now],
  );
  return Number(result.rows[0]?.count ?? 0);
}
