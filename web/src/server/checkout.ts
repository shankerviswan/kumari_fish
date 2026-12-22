import type pg from "pg";
import { getPool, withTx } from "./db";
import { DomainError } from "./errors";
import { applyInventory, lockVariants, sellable } from "./inventory";
import { newOrderToken, saveOrderToken } from "./orderLink";
import { quoteCart, type PriceLine } from "./pricing";
import { recordInitialStatus } from "./transitions";

export type CartLine =
  | { kind: "variant"; variantId: number; quantity: number }
  | { kind: "combo"; comboId: number; quantity: number };

export type DeliveryMode = "local" | "courier";

export type CheckoutInput = {
  lines: CartLine[];
  phone: string;
  customerName: string;
  deliveryMode?: DeliveryMode;
  locality?: string;
  city?: string;
  state?: string;
  pin: string;
  streetAddress: string;
  landmark?: string;
  packingNote?: string;
  slotId?: number;
  couponCode?: string;
  channel: "online" | "cod";
  clientTotalPaise?: number;
  now?: Date;
};

export type CheckoutResult = {
  orderId: number;
  status: string;
  paymentStatus: string;
  totalPaise: number;
  itemsPaise: number;
  discountPaise: number;
  deliveryPaise: number;
  taxPaise: number;
  token: string;
  holdUntil: Date | null;
};

export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10) throw new DomainError("PHONE", "Enter a valid mobile number.");
  return digits.slice(-10);
}

export async function checkout(input: CheckoutInput): Promise<CheckoutResult> {
  const now = input.now ?? new Date();
  const phone = normalizePhone(input.phone);
  return withTx(async (client) => checkoutInTx(client, { ...input, phone }, now));
}

async function checkoutInTx(client: pg.PoolClient, input: CheckoutInput & { phone: string }, now: Date): Promise<CheckoutResult> {
  if (input.lines.length === 0) throw new DomainError("CART", "The cart is empty.");
  for (const line of input.lines) {
    if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
      throw new DomainError("CART", "Quantity must be a positive whole number.");
    }
  }
  const deliveryMode: DeliveryMode = input.deliveryMode ?? "local";
  const pin = input.pin.trim();
  const streetAddress = input.streetAddress.trim();
  if (!streetAddress) {
    throw new DomainError("ADDRESS", "Enter your street address for delivery.");
  }
  const landmark = input.landmark?.trim() || null;
  const rawPackingNote = input.packingNote?.trim() ?? "";
  const packingNote = rawPackingNote ? rawPackingNote.slice(0, 300) : null;

  const settings = await client.query<{
    online_hold_minutes: number;
    cod_hold_minutes: number;
    discount_cap_paise: number;
    open_order_link_days: number;
    online_payments_enabled: boolean;
    courier_enabled: boolean;
    courier_charge_paise: number;
    courier_free_above_paise: number;
  }>(
    `SELECT online_hold_minutes, cod_hold_minutes, discount_cap_paise, open_order_link_days,
            online_payments_enabled, courier_enabled, courier_charge_paise, courier_free_above_paise
     FROM settings WHERE id = 1`,
  );
  const config = settings.rows[0];
  if (!config) throw new DomainError("SETTINGS", "Store settings are missing.");

  let zoneId: number | null = null;
  let deliveryLocality: string | null = null;
  let deliveryCity: string | null = null;
  let deliveryState: string | null = null;
  let deliveryPricing: { chargePaise: number; freeAbovePaise: number };

  if (deliveryMode === "courier") {
    if (!config.courier_enabled) {
      throw new DomainError("ZONE", "Courier delivery is currently unavailable.");
    }
    if (input.channel !== "online") {
      throw new DomainError("PAYMENT", "Courier orders require online prepaid payment.");
    }
    if (!config.online_payments_enabled) {
      throw new DomainError("PAYMENTS", "Online payments are disabled.");
    }
    if (!/^[1-9][0-9]{5}$/.test(pin)) {
      throw new DomainError("ZONE", "Enter a valid 6-digit Indian PIN code.");
    }
    const city = input.city?.trim() ?? "";
    const state = input.state?.trim() ?? "";
    if (!city || !state) {
      throw new DomainError("ADDRESS", "Enter your city and state for courier delivery.");
    }
    deliveryCity = city;
    deliveryState = state;
    deliveryPricing = {
      chargePaise: config.courier_charge_paise,
      freeAbovePaise: config.courier_free_above_paise,
    };
  } else {
    if (input.channel === "online" && !config.online_payments_enabled) {
      throw new DomainError("PAYMENTS", "Online payments are disabled.");
    }
    const locality = input.locality?.trim() ?? "";
    const zone = await client.query<{ id: number; charge_paise: number; free_above_paise: number }>(
      `SELECT z.id, z.charge_paise, z.free_above_paise
       FROM localities l
       JOIN zones z ON z.id = l.zone_id
       WHERE lower(l.locality) = lower($1) AND l.pin = $2`,
      [locality, pin],
    );
    if (!zone.rows[0]) {
      throw new DomainError("ZONE", "We don't deliver here yet.");
    }
    zoneId = zone.rows[0].id;
    deliveryLocality = locality;
    deliveryPricing = {
      chargePaise: zone.rows[0].charge_paise,
      freeAbovePaise: zone.rows[0].free_above_paise,
    };
  }

  const draft = await loadLines(client, input.lines);
  const draftDemand = new Map<number, number>();
  for (const line of draft) {
    for (const component of line.components) {
      draftDemand.set(component.variantId, (draftDemand.get(component.variantId) ?? 0) + component.quantity);
    }
  }

  const coupon = input.couponCode ? await lockCoupon(client, input.couponCode, now) : null;
  let slot: { id: number; capacity: number; cutoff_at: Date } | null = null;
  if (deliveryMode === "local") {
    if (!input.slotId || !Number.isInteger(input.slotId)) {
      throw new DomainError("SLOT", "Choose a delivery slot.");
    }
    slot = await lockSlot(client, input.slotId, now);
  }
  await lockVariants(client, [...draftDemand.keys()]);
  const priced = await loadLines(client, input.lines);
  const demand = new Map<number, number>();
  for (const line of priced) {
    for (const component of line.components) {
      demand.set(component.variantId, (demand.get(component.variantId) ?? 0) + component.quantity);
    }
  }

  const locked = await lockVariants(client, [...demand.keys()]);
  for (const row of locked) {
    const needed = demand.get(row.id) ?? 0;
    if (sellable(row) < needed) {
      throw new DomainError("STOCK", `Not enough stock for ${row.name_en} ${row.size_label}.`);
    }
  }

  let quote;
  try {
    quote = quoteCart({
      lines: priced,
      coupon: coupon
        ? {
            discountType: coupon.discount_type,
            discountValue: coupon.discount_value,
            minEligiblePaise: coupon.min_eligible_paise,
          }
        : null,
      discountCapPaise: config.discount_cap_paise,
      zone: deliveryPricing,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "COUPON_MIN") {
      throw new DomainError("COUPON", "This coupon needs a higher eligible item total.");
    }
    if (error instanceof Error && error.message === "COUPON_CAP") {
      throw new DomainError("COUPON", "This coupon is above the owner discount cap.");
    }
    throw error;
  }

  if (coupon) {
    const uses = await countCouponUses(client, coupon.id);
    if (uses >= coupon.usage_limit) {
      throw new DomainError("COUPON", "This coupon has reached its use limit.");
    }
    if (quote.discountPaise === 0) {
      throw new DomainError("COUPON", "This coupon does not apply to the items in the cart.");
    }
  }

  if (input.clientTotalPaise !== undefined && input.clientTotalPaise !== quote.totalPaise) {
    throw new DomainError("TOTAL", "The total changed. Refresh and try again.");
  }

  if (slot) {
    const activeInSlot = await countSlotOrders(client, slot.id);
    if (activeInSlot >= slot.capacity) {
      throw new DomainError("SLOT", "This delivery slot is full.");
    }
  }

  const returning = await isReturningCustomer(client, input.phone);
  const codReturning = input.channel === "cod" && returning;
  const status = input.channel === "online" ? "PendingPayment" : codReturning ? "Confirmed" : "AwaitingConfirmation";
  const paymentStatus = input.channel === "online" ? "Pending" : "Unpaid";
  const holdKind = input.channel === "online" ? "online" : codReturning ? "none" : "cod";
  const holdMinutes = input.channel === "online" ? config.online_hold_minutes : config.cod_hold_minutes;
  const requestedHold = new Date(now.getTime() + holdMinutes * 60_000);
  const holdUntil =
    holdKind === "none"
      ? null
      : slot
        ? requestedHold < slot.cutoff_at
          ? requestedHold
          : slot.cutoff_at
        : requestedHold;

  const inserted = await client.query<{ id: number }>(
    `INSERT INTO orders (
      status, payment_status, channel, customer_name, phone, slot_id, coupon_id, zone_id,
      delivery_mode, delivery_pin, delivery_locality, delivery_city, delivery_state,
      street_address, landmark, packing_note,
      items_paise, discount_paise, delivery_paise, tax_paise, total_paise,
      hold_kind, hold_until
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8,
      $9, $10, $11, $12, $13,
      $14, $15, $16,
      $17, $18, $19, $20, $21,
      $22, $23
    ) RETURNING id`,
    [
      status,
      paymentStatus,
      input.channel,
      input.customerName,
      input.phone,
      slot?.id ?? null,
      coupon?.id ?? null,
      zoneId,
      deliveryMode,
      pin,
      deliveryLocality,
      deliveryCity,
      deliveryState,
      streetAddress,
      landmark,
      packingNote,
      quote.itemsPaise,
      quote.discountPaise,
      quote.deliveryPaise,
      quote.taxPaise,
      quote.totalPaise,
      holdKind,
      holdUntil,
    ],
  );
  const orderId = inserted.rows[0].id;
  await recordInitialStatus(client, {
    orderId,
    status,
    actor: "customer",
    reason: input.channel === "online" ? "online checkout" : "COD checkout",
  });

  for (const line of quote.lines) {
    const lineRow = await client.query<{ id: number }>(
      `INSERT INTO order_lines (
        order_id, line_kind, variant_id, combo_id, name_en, name_ta, size_label,
        unit_price_paise, quantity, discount_paise, tax_paise, tax_rate_bps
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING id`,
      [
        orderId,
        line.kind,
        line.variantId,
        line.comboId,
        line.nameEn,
        line.nameTa,
        line.sizeLabel ?? null,
        line.unitPricePaise,
        line.quantity,
        line.discountPaise,
        line.taxPaise,
        line.taxRateBps,
      ],
    );
    for (const component of line.components) {
      await client.query(
        `INSERT INTO order_line_components (order_id, order_line_id, variant_id, quantity)
         VALUES ($1, $2, $3, $4)`,
        [orderId, lineRow.rows[0].id, component.variantId, component.quantity],
      );
      await applyInventory(client, {
        variantId: component.variantId,
        type: "reserve",
        quantity: component.quantity,
        reason: "checkout reservation",
        actor: "customer",
        orderId,
        orderLineId: lineRow.rows[0].id,
      });
      if (codReturning) {
        await applyInventory(client, {
          variantId: component.variantId,
          type: "confirm",
          quantity: component.quantity,
          reason: "returning COD customer confirmed at checkout",
          actor: "system",
          orderId,
          orderLineId: lineRow.rows[0].id,
        });
      }
    }
  }

  if (input.channel === "online") {
    await client.query(
      `INSERT INTO payment_attempts (order_id, amount_paise, status) VALUES ($1, $2, 'pending')`,
      [orderId, quote.totalPaise],
    );
  }

  const token = newOrderToken();
  const expiresAt = new Date(now.getTime() + config.open_order_link_days * 24 * 60 * 60 * 1000);
  await saveOrderToken(client, orderId, token, expiresAt);

  return {
    orderId,
    status,
    paymentStatus,
    totalPaise: quote.totalPaise,
    itemsPaise: quote.itemsPaise,
    discountPaise: quote.discountPaise,
    deliveryPaise: quote.deliveryPaise,
    taxPaise: quote.taxPaise,
    token,
    holdUntil,
  };
}

async function loadLines(client: pg.PoolClient, lines: CartLine[]): Promise<PriceLine[]> {
  const priced: PriceLine[] = [];
  for (const line of lines) {
    if (line.kind === "variant") {
      const row = await client.query<{
        id: number;
        price_paise: number;
        tax_rate_bps: number;
        size_label: string;
        name_en: string;
        name_ta: string | null;
      }>(
        `SELECT v.id, v.price_paise, v.tax_rate_bps, v.size_label,
                en.name AS name_en, ta.name AS name_ta
         FROM variants v
         JOIN product_translations en ON en.product_id = v.product_id AND en.locale = 'en'
         LEFT JOIN product_translations ta ON ta.product_id = v.product_id AND ta.locale = 'ta'
         WHERE v.id = $1`,
        [line.variantId],
      );
      const variant = row.rows[0];
      if (!variant) throw new DomainError("CART", "A selected item is no longer in the catalogue.");
      priced.push({
        kind: "variant",
        nameEn: `${variant.name_en} ${variant.size_label}`,
        nameTa: variant.name_ta ? `${variant.name_ta} ${variant.size_label}` : null,
        sizeLabel: variant.size_label,
        unitPricePaise: variant.price_paise,
        quantity: line.quantity,
        taxRateBps: variant.tax_rate_bps,
        couponEligible: true,
        variantId: variant.id,
        comboId: null,
        components: [{ variantId: variant.id, quantity: line.quantity }],
      });
    } else {
      const combo = await client.query<{
        id: number;
        name_en: string;
        name_ta: string | null;
        price_paise: number;
        tax_rate_bps: number;
        active: boolean;
      }>(
        `SELECT c.id, c.price_paise, c.tax_rate_bps, c.active,
                en.name AS name_en, ta.name AS name_ta
         FROM combos c
         JOIN combo_translations en ON en.combo_id = c.id AND en.locale = 'en'
         LEFT JOIN combo_translations ta ON ta.combo_id = c.id AND ta.locale = 'ta'
         WHERE c.id = $1`,
        [line.comboId],
      );
      const comboRow = combo.rows[0];
      if (!comboRow || !comboRow.active) throw new DomainError("CART", "That combo is not available.");
      const components = await client.query<{ variant_id: number; quantity: number }>(
        `SELECT variant_id, quantity FROM combo_components WHERE combo_id = $1 ORDER BY variant_id`,
        [line.comboId],
      );
      if (components.rows.length === 0) throw new DomainError("CART", "That combo has no components.");
      priced.push({
        kind: "combo",
        nameEn: comboRow.name_en,
        nameTa: comboRow.name_ta,
        sizeLabel: null,
        unitPricePaise: comboRow.price_paise,
        quantity: line.quantity,
        taxRateBps: comboRow.tax_rate_bps,
        couponEligible: false,
        variantId: null,
        comboId: comboRow.id,
        components: components.rows.map((component) => ({
          variantId: component.variant_id,
          quantity: component.quantity * line.quantity,
        })),
      });
    }
  }
  return priced;
}

async function lockCoupon(client: pg.PoolClient, code: string, now: Date) {
  const result = await client.query<{
    id: number;
    discount_type: "percent" | "flat";
    discount_value: number;
    min_eligible_paise: number;
    usage_limit: number;
    expires_at: Date | null;
    active: boolean;
  }>(
    `SELECT id, discount_type, discount_value, min_eligible_paise, usage_limit, expires_at, active
     FROM coupons WHERE code = $1 FOR UPDATE`,
    [code.trim().toUpperCase()],
  );
  const coupon = result.rows[0];
  if (!coupon || !coupon.active) throw new DomainError("COUPON", "This coupon is not valid.");
  if (coupon.expires_at && coupon.expires_at <= now) throw new DomainError("COUPON", "This coupon has expired.");
  return coupon;
}

async function lockSlot(client: pg.PoolClient, slotId: number, now: Date) {
  const result = await client.query<{ id: number; capacity: number; cutoff_at: Date }>(
    `SELECT id, capacity, cutoff_at FROM slots WHERE id = $1 FOR UPDATE`,
    [slotId],
  );
  const slot = result.rows[0];
  if (!slot) throw new DomainError("SLOT", "Choose a delivery slot.");
  if (slot.cutoff_at <= now) throw new DomainError("SLOT", "This delivery slot is past its cut-off.");
  return slot;
}

export async function countCouponUses(client: pg.PoolClient, couponId: number): Promise<number> {
  const result = await client.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM orders WHERE coupon_id = $1 AND status <> 'Cancelled'`,
    [couponId],
  );
  return Number(result.rows[0].count);
}

async function countSlotOrders(client: pg.PoolClient, slotId: number): Promise<number> {
  const result = await client.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM orders WHERE slot_id = $1 AND status <> 'Cancelled'`,
    [slotId],
  );
  return Number(result.rows[0].count);
}

async function isReturningCustomer(client: pg.PoolClient, phone: string): Promise<boolean> {
  const result = await client.query<{ exists: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM orders WHERE phone = $1 AND status = 'Delivered') AS exists`,
    [phone],
  );
  return result.rows[0].exists;
}

export async function comboIsAvailable(comboId: number): Promise<boolean> {
  const pool = getPool();
  const result = await pool.query<{ available: boolean }>(
    `SELECT c.active
        AND EXISTS (SELECT 1 FROM combo_components cc WHERE cc.combo_id = c.id)
        AND NOT EXISTS (
          SELECT 1
          FROM combo_components cc
          JOIN variants v ON v.id = cc.variant_id
          WHERE cc.combo_id = c.id
            AND (v.on_hand - v.reserved - v.committed) < cc.quantity
        ) AS available
     FROM combos c
     WHERE c.id = $1`,
    [comboId],
  );
  return result.rows[0]?.available === true;
}
