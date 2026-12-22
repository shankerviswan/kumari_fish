import type pg from "pg";
import { getPool, withTx } from "./db";
import { DomainError } from "./errors";

export type OpsShopSettings = {
  brandName: string;
  address: string;
  orderHours: string;
  phoneDisplay: string;
  whatsappE164: string;
  fssai: string;
  onlinePaymentsEnabled: boolean;
  razorpayConfigured: boolean;
  courierEnabled: boolean;
  courierChargePaise: number;
  courierFreeAbovePaise: number;
  courierEtaText: string;
};

export type OpsLocality = {
  id: number;
  zoneId: number;
  pin: string;
  locality: string;
};

export type OpsZone = {
  id: number;
  name: string;
  chargePaise: number;
  freeAbovePaise: number;
  localities: OpsLocality[];
};

export type OpsSlot = {
  id: number;
  name: string;
  capacity: number;
  booked: number;
  cutoffAt: string;
  active: boolean;
};

export type OpsSettingsData = {
  shop: OpsShopSettings;
  zones: OpsZone[];
  slots: OpsSlot[];
};

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

const BARE_LOCAL_DATETIME =
  /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(:\d{2}(?:\.\d+)?)?$/;
const OFFSET_DATETIME =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i;

function isRazorpayConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

function parseCutoffAt(raw: string): Date {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new DomainError("VALIDATION", "Cutoff date and time are required.");
  }

  let normalized: string;
  const bareMatch = BARE_LOCAL_DATETIME.exec(trimmed);
  if (bareMatch) {
    // Interpret bare datetime-local values (with optional seconds/ms) in IST (+05:30).
    const secondsPart = bareMatch[2] ?? ":00";
    normalized = `${bareMatch[1]}${secondsPart}+05:30`;
  } else if (OFFSET_DATETIME.test(trimmed)) {
    normalized = trimmed;
  } else {
    throw new DomainError("VALIDATION", "Enter a valid cutoff date and time.");
  }

  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    throw new DomainError("VALIDATION", "Enter a valid cutoff date and time.");
  }
  return parsed;
}

function parseNonNegativeInt(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || !Number.isInteger(value) || value < 0) {
    throw new DomainError("VALIDATION", `${label} must be a non-negative whole number.`);
  }
  return value;
}

function parsePositiveId(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || !Number.isInteger(value) || value <= 0) {
    throw new DomainError("VALIDATION", `${label} is required.`);
  }
  return value;
}

async function recordAudit(
  client: pg.PoolClient,
  entity: string,
  entityId: string,
  action: string,
  actor: string,
  details: Record<string, unknown>,
): Promise<void> {
  await client.query(
    `INSERT INTO audit_log (entity, entity_id, action, actor, details)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [entity, entityId, action, actor, JSON.stringify(details)],
  );
}

export async function readOpsSettings(): Promise<OpsSettingsData> {
  const pool = getPool();

  const [settingsResult, zonesResult, localitiesResult, slotsResult] = await Promise.all([
    pool.query<{
      brand_name: string;
      address: string;
      order_hours: string;
      phone_display: string;
      whatsapp_e164: string;
      fssai: string;
      online_payments_enabled: boolean;
      courier_enabled: boolean;
      courier_charge_paise: number;
      courier_free_above_paise: number;
      courier_eta_text: string;
    }>(
      `SELECT brand_name, address, order_hours, phone_display, whatsapp_e164, fssai,
              online_payments_enabled, courier_enabled, courier_charge_paise,
              courier_free_above_paise, courier_eta_text
       FROM settings
       WHERE id = 1`,
    ),
    pool.query<{
      id: number;
      name: string;
      charge_paise: number;
      free_above_paise: number;
    }>(
      `SELECT id, name, charge_paise, free_above_paise
       FROM zones
       ORDER BY id ASC`,
    ),
    pool.query<{
      id: number;
      zone_id: number;
      pin: string;
      locality: string;
    }>(
      `SELECT id, zone_id, pin, locality
       FROM localities
       ORDER BY pin ASC, locality ASC, id ASC`,
    ),
    pool.query<{
      id: number;
      name: string;
      capacity: number;
      cutoff_at: Date | string;
      booked: number;
      is_open: boolean;
    }>(
      `SELECT
        s.id,
        s.name,
        s.capacity,
        s.cutoff_at,
        COUNT(o.id)::int AS booked,
        (s.cutoff_at > now()) AS is_open
       FROM slots s
       LEFT JOIN orders o ON o.slot_id = s.id AND o.status <> 'Cancelled'
       GROUP BY s.id
       ORDER BY s.cutoff_at DESC, s.id DESC
       LIMIT 20`,
    ),
  ]);

  const row = settingsResult.rows[0];
  const shop: OpsShopSettings = {
    brandName: row?.brand_name ?? "Kumari Fish Market",
    address: row?.address ?? "",
    orderHours: row?.order_hours ?? "",
    phoneDisplay: row?.phone_display ?? "",
    whatsappE164: row?.whatsapp_e164 ?? "",
    fssai: row?.fssai ?? "",
    onlinePaymentsEnabled: Boolean(row?.online_payments_enabled),
    razorpayConfigured: isRazorpayConfigured(),
    courierEnabled: row?.courier_enabled ?? true,
    courierChargePaise: row?.courier_charge_paise ?? 9900,
    courierFreeAbovePaise: row?.courier_free_above_paise ?? 120000,
    courierEtaText:
      row?.courier_eta_text ?? "Orders before 2 PM dispatch same day · 3–5 working days",
  };

  const localitiesByZone = new Map<number, OpsLocality[]>();
  for (const loc of localitiesResult.rows) {
    const list = localitiesByZone.get(loc.zone_id) ?? [];
    list.push({
      id: loc.id,
      zoneId: loc.zone_id,
      pin: loc.pin,
      locality: loc.locality,
    });
    localitiesByZone.set(loc.zone_id, list);
  }

  const zones: OpsZone[] = zonesResult.rows.map((zone) => ({
    id: zone.id,
    name: zone.name,
    chargePaise: zone.charge_paise,
    freeAbovePaise: zone.free_above_paise,
    localities: localitiesByZone.get(zone.id) ?? [],
  }));

  const slots: OpsSlot[] = slotsResult.rows.map((slot) => ({
    id: slot.id,
    name: slot.name,
    capacity: slot.capacity,
    booked: Number(slot.booked),
    cutoffAt: toIsoString(slot.cutoff_at),
    active: slot.is_open,
  }));

  return { shop, zones, slots };
}

export async function updateShopSettings(
  input: {
    brandName: string;
    address: string;
    orderHours: string;
    phoneDisplay: string;
    whatsappE164: string;
    fssai: string;
    onlinePaymentsEnabled?: boolean;
    courierEnabled?: boolean;
    courierChargePaise?: number;
    courierFreeAbovePaise?: number;
    courierEtaText?: string;
  },
  actor = "staff",
): Promise<OpsShopSettings> {
  const brandName = input.brandName.trim();
  const address = input.address.trim();
  const orderHours = input.orderHours.trim();
  const phoneDisplay = input.phoneDisplay.trim();
  const whatsappE164 = input.whatsappE164.replace(/\D/g, "");
  const fssai = input.fssai.trim();

  if (!brandName) {
    throw new DomainError("VALIDATION", "Brand name is required.");
  }
  if (whatsappE164 && (whatsappE164.length < 10 || whatsappE164.length > 15)) {
    throw new DomainError(
      "VALIDATION",
      "WhatsApp number must be 10 to 15 digits with country code (e.g. 919842100000).",
    );
  }
  if (
    input.onlinePaymentsEnabled !== undefined &&
    typeof input.onlinePaymentsEnabled !== "boolean"
  ) {
    throw new DomainError("VALIDATION", "onlinePaymentsEnabled must be a boolean.");
  }
  if (input.courierEnabled !== undefined && typeof input.courierEnabled !== "boolean") {
    throw new DomainError("VALIDATION", "courierEnabled must be a boolean.");
  }
  const courierChargePaise =
    input.courierChargePaise !== undefined
      ? parseNonNegativeInt(input.courierChargePaise, "Courier delivery charge")
      : null;
  const courierFreeAbovePaise =
    input.courierFreeAbovePaise !== undefined
      ? parseNonNegativeInt(input.courierFreeAbovePaise, "Courier free delivery threshold")
      : null;
  const courierEtaText =
    input.courierEtaText !== undefined ? input.courierEtaText.trim() : null;
  if (courierEtaText !== null && !courierEtaText) {
    throw new DomainError("VALIDATION", "Courier ETA text is required.");
  }

  return withTx(async (client) => {
    const result = await client.query<{
      online_payments_enabled: boolean;
      courier_enabled: boolean;
      courier_charge_paise: number;
      courier_free_above_paise: number;
      courier_eta_text: string;
    }>(
      `INSERT INTO settings (
        id, online_hold_minutes, cod_hold_minutes, discount_cap_paise,
        order_link_days_after_delivery, open_order_link_days, online_payments_enabled,
        brand_name, address, order_hours, phone_display, whatsapp_e164, fssai,
        courier_enabled, courier_charge_paise, courier_free_above_paise, courier_eta_text
      ) VALUES (
        1, 15, 180, 500000, 7, 30, COALESCE($7, false),
        $1, $2, $3, $4, $5, $6,
        COALESCE($8, true), COALESCE($9, 9900), COALESCE($10, 120000),
        COALESCE($11, 'Orders before 2 PM dispatch same day · 3–5 working days')
      )
      ON CONFLICT (id) DO UPDATE SET
        brand_name = EXCLUDED.brand_name,
        address = EXCLUDED.address,
        order_hours = EXCLUDED.order_hours,
        phone_display = EXCLUDED.phone_display,
        whatsapp_e164 = EXCLUDED.whatsapp_e164,
        fssai = EXCLUDED.fssai,
        online_payments_enabled = COALESCE($7, settings.online_payments_enabled),
        courier_enabled = COALESCE($8, settings.courier_enabled),
        courier_charge_paise = COALESCE($9, settings.courier_charge_paise),
        courier_free_above_paise = COALESCE($10, settings.courier_free_above_paise),
        courier_eta_text = COALESCE($11, settings.courier_eta_text)
      RETURNING online_payments_enabled, courier_enabled, courier_charge_paise,
                courier_free_above_paise, courier_eta_text`,
      [
        brandName,
        address,
        orderHours,
        phoneDisplay,
        whatsappE164,
        fssai,
        input.onlinePaymentsEnabled ?? null,
        input.courierEnabled ?? null,
        courierChargePaise,
        courierFreeAbovePaise,
        courierEtaText,
      ],
    );

    const saved = result.rows[0];
    const onlinePaymentsEnabled = Boolean(saved?.online_payments_enabled);
    const savedCourierEnabled = Boolean(saved?.courier_enabled);
    const savedCourierChargePaise = saved?.courier_charge_paise ?? 9900;
    const savedCourierFreeAbovePaise = saved?.courier_free_above_paise ?? 120000;
    const savedCourierEtaText =
      saved?.courier_eta_text ?? "Orders before 2 PM dispatch same day · 3–5 working days";

    await recordAudit(client, "settings", "1", "update_shop", actor, {
      brandName,
      phoneDisplay,
      whatsappE164,
      onlinePaymentsEnabled,
      courierEnabled: savedCourierEnabled,
      courierChargePaise: savedCourierChargePaise,
      courierFreeAbovePaise: savedCourierFreeAbovePaise,
      courierEtaText: savedCourierEtaText,
    });

    return {
      brandName,
      address,
      orderHours,
      phoneDisplay,
      whatsappE164,
      fssai,
      onlinePaymentsEnabled,
      razorpayConfigured: isRazorpayConfigured(),
      courierEnabled: savedCourierEnabled,
      courierChargePaise: savedCourierChargePaise,
      courierFreeAbovePaise: savedCourierFreeAbovePaise,
      courierEtaText: savedCourierEtaText,
    };
  });
}

export async function createZone(
  input: {
    name: string;
    chargePaise: number;
    freeAbovePaise: number;
  },
  actor = "staff",
): Promise<OpsZone> {
  const name = input.name.trim();
  if (!name) {
    throw new DomainError("VALIDATION", "Zone name is required.");
  }
  const chargePaise = parseNonNegativeInt(input.chargePaise, "Delivery charge");
  const freeAbovePaise = parseNonNegativeInt(input.freeAbovePaise, "Free delivery threshold");

  return withTx(async (client) => {
    try {
      const result = await client.query<{
        id: number;
        name: string;
        charge_paise: number;
        free_above_paise: number;
      }>(
        `INSERT INTO zones (name, charge_paise, free_above_paise)
         VALUES ($1, $2, $3)
         RETURNING id, name, charge_paise, free_above_paise`,
        [name, chargePaise, freeAbovePaise],
      );

      const created = result.rows[0];
      await recordAudit(client, "zone", String(created.id), "create", actor, {
        name: created.name,
        chargePaise: created.charge_paise,
        freeAbovePaise: created.free_above_paise,
      });

      return {
        id: created.id,
        name: created.name,
        chargePaise: created.charge_paise,
        freeAbovePaise: created.free_above_paise,
        localities: [],
      };
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        (error as { code?: string }).code === "23505"
      ) {
        throw new DomainError("CONFLICT", "A delivery zone with that name already exists.");
      }
      throw error;
    }
  });
}

export async function updateZone(
  input: {
    zoneId: number;
    name: string;
    chargePaise: number;
    freeAbovePaise: number;
  },
  actor = "staff",
): Promise<{ id: number; name: string; chargePaise: number; freeAbovePaise: number }> {
  const zoneId = parsePositiveId(input.zoneId, "Zone");
  const name = input.name.trim();
  if (!name) {
    throw new DomainError("VALIDATION", "Zone name is required.");
  }
  const chargePaise = parseNonNegativeInt(input.chargePaise, "Delivery charge");
  const freeAbovePaise = parseNonNegativeInt(input.freeAbovePaise, "Free delivery threshold");

  return withTx(async (client) => {
    try {
      const result = await client.query<{
        id: number;
        name: string;
        charge_paise: number;
        free_above_paise: number;
      }>(
        `UPDATE zones
         SET name = $2,
             charge_paise = $3,
             free_above_paise = $4
         WHERE id = $1
         RETURNING id, name, charge_paise, free_above_paise`,
        [zoneId, name, chargePaise, freeAbovePaise],
      );

      const updated = result.rows[0];
      if (!updated) {
        throw new DomainError("NOT_FOUND", "Delivery zone not found.");
      }

      await recordAudit(client, "zone", String(zoneId), "update", actor, {
        name,
        chargePaise,
        freeAbovePaise,
      });

      return {
        id: updated.id,
        name: updated.name,
        chargePaise: updated.charge_paise,
        freeAbovePaise: updated.free_above_paise,
      };
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        (error as { code?: string }).code === "23505"
      ) {
        throw new DomainError("CONFLICT", "Another delivery zone already uses that name.");
      }
      throw error;
    }
  });
}

export async function addLocality(
  input: {
    zoneId: number;
    pin: string;
    locality: string;
  },
  actor = "staff",
): Promise<{ added: boolean; locality: OpsLocality | null }> {
  const zoneId = parsePositiveId(input.zoneId, "Zone");
  const pin = input.pin.trim();
  const locality = input.locality.trim();

  if (!/^\d{6}$/.test(pin)) {
    throw new DomainError("VALIDATION", "PIN must be a 6-digit number.");
  }
  if (!locality) {
    throw new DomainError("VALIDATION", "Locality name is required.");
  }

  return withTx(async (client) => {
    const zoneExists = await client.query(`SELECT 1 FROM zones WHERE id = $1`, [zoneId]);
    if (zoneExists.rowCount === 0) {
      throw new DomainError("NOT_FOUND", "Delivery zone not found.");
    }

    const result = await client.query<{
      id: number;
      zone_id: number;
      pin: string;
      locality: string;
    }>(
      `INSERT INTO localities (zone_id, pin, locality)
       VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING
       RETURNING id, zone_id, pin, locality`,
      [zoneId, pin, locality],
    );

    const inserted = result.rows[0];
    if (!inserted) {
      return { added: false, locality: null };
    }

    await recordAudit(client, "locality", String(inserted.id), "create", actor, {
      zoneId,
      pin,
      locality,
    });

    return {
      added: true,
      locality: {
        id: inserted.id,
        zoneId: inserted.zone_id,
        pin: inserted.pin,
        locality: inserted.locality,
      },
    };
  });
}

export async function deleteLocality(
  input: { localityId: number },
  actor = "staff",
): Promise<{ deleted: boolean }> {
  const localityId = parsePositiveId(input.localityId, "Locality");

  return withTx(async (client) => {
    const result = await client.query<{ id: number; pin: string; locality: string; zone_id: number }>(
      `DELETE FROM localities
       WHERE id = $1
       RETURNING id, pin, locality, zone_id`,
      [localityId],
    );

    const removed = result.rows[0];
    if (!removed) {
      throw new DomainError("NOT_FOUND", "Locality not found.");
    }

    await recordAudit(client, "locality", String(localityId), "delete", actor, {
      zoneId: removed.zone_id,
      pin: removed.pin,
      locality: removed.locality,
    });

    return { deleted: true };
  });
}

export async function createSlot(
  input: {
    name: string;
    deliveryDate?: string;
    cutoffAt: string;
    capacity: number;
  },
  actor = "staff",
): Promise<OpsSlot> {
  const baseName = input.name.trim();
  if (!baseName) {
    throw new DomainError("VALIDATION", "Slot name is required.");
  }

  const deliveryDate = input.deliveryDate?.trim();
  const formattedDate =
    deliveryDate && /^\d{4}-\d{2}-\d{2}$/.test(deliveryDate)
      ? new Intl.DateTimeFormat("en-IN", {
          timeZone: "Asia/Kolkata",
          day: "numeric",
          month: "short",
        }).format(new Date(`${deliveryDate}T00:00:00+05:30`))
      : null;

  const slotName =
    formattedDate && !baseName.toLowerCase().includes(formattedDate.toLowerCase())
      ? `${baseName} (${formattedDate})`
      : baseName;

  const cutoffDate = parseCutoffAt(input.cutoffAt);
  if (cutoffDate <= new Date()) {
    throw new DomainError("VALIDATION", "Cutoff date and time must be in the future.");
  }
  const capacity = parseNonNegativeInt(input.capacity, "Slot capacity");

  return withTx(async (client) => {
    const result = await client.query<{
      id: number;
      name: string;
      capacity: number;
      cutoff_at: Date | string;
      is_open: boolean;
    }>(
      `INSERT INTO slots (name, capacity, cutoff_at)
       VALUES ($1, $2, $3)
       RETURNING id, name, capacity, cutoff_at, (cutoff_at > now()) AS is_open`,
      [slotName, capacity, cutoffDate.toISOString()],
    );

    const created = result.rows[0];
    await recordAudit(client, "slot", String(created.id), "create", actor, {
      name: created.name,
      capacity: created.capacity,
      cutoffAt: toIsoString(created.cutoff_at),
    });

    return {
      id: created.id,
      name: created.name,
      capacity: created.capacity,
      booked: 0,
      cutoffAt: toIsoString(created.cutoff_at),
      active: created.is_open,
    };
  });
}

export async function updateSlot(
  input: {
    slotId: number;
    active?: boolean;
    capacity?: number;
    cutoffAt?: string;
  },
  actor = "staff",
): Promise<OpsSlot> {
  const slotId = parsePositiveId(input.slotId, "Slot");

  return withTx(async (client) => {
    const currentResult = await client.query<{
      id: number;
      name: string;
      capacity: number;
      cutoff_at: Date;
    }>(
      `SELECT id, name, capacity, cutoff_at
       FROM slots
       WHERE id = $1
       FOR UPDATE`,
      [slotId],
    );

    const current = currentResult.rows[0];
    if (!current) {
      throw new DomainError("NOT_FOUND", "Delivery slot not found.");
    }

    const bookedResult = await client.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count
       FROM orders
       WHERE slot_id = $1 AND status <> 'Cancelled'`,
      [slotId],
    );
    const booked = Number(bookedResult.rows[0]?.count ?? 0);

    const nextCapacity =
      input.capacity !== undefined
        ? parseNonNegativeInt(input.capacity, "Slot capacity")
        : current.capacity;

    if (nextCapacity < booked) {
      throw new DomainError(
        "CONFLICT",
        `Capacity cannot be lower than the ${booked} active ${booked === 1 ? "order" : "orders"} already booked.`,
      );
    }

    // Checkout treats a slot as open while cutoff_at > now().
    let updatedResult;
    if (input.cutoffAt === undefined && input.active === false) {
      updatedResult = await client.query<{
        id: number;
        name: string;
        capacity: number;
        cutoff_at: Date | string;
        is_open: boolean;
      }>(
        `UPDATE slots
         SET capacity = $2,
             cutoff_at = LEAST(cutoff_at, now() - interval '1 second')
         WHERE id = $1
         RETURNING id, name, capacity, cutoff_at, (cutoff_at > now()) AS is_open`,
        [slotId, nextCapacity],
      );
    } else {
      let nextCutoffIso: string;
      if (input.cutoffAt !== undefined) {
        nextCutoffIso = parseCutoffAt(input.cutoffAt).toISOString();
      } else if (input.active === true) {
        const now = new Date();
        if (current.cutoff_at.getTime() > now.getTime()) {
          nextCutoffIso = current.cutoff_at.toISOString();
        } else {
          nextCutoffIso = new Date(now.getTime() + 4 * 60 * 60 * 1000).toISOString();
        }
      } else {
        nextCutoffIso = current.cutoff_at.toISOString();
      }

      updatedResult = await client.query<{
        id: number;
        name: string;
        capacity: number;
        cutoff_at: Date | string;
        is_open: boolean;
      }>(
        `UPDATE slots
         SET capacity = $2,
             cutoff_at = $3
         WHERE id = $1
         RETURNING id, name, capacity, cutoff_at, (cutoff_at > now()) AS is_open`,
        [slotId, nextCapacity, nextCutoffIso],
      );
    }

    const updated = updatedResult.rows[0];
    await recordAudit(client, "slot", String(slotId), "update", actor, {
      capacity: updated.capacity,
      cutoffAt: toIsoString(updated.cutoff_at),
      active: updated.is_open,
    });

    return {
      id: updated.id,
      name: updated.name,
      capacity: updated.capacity,
      booked,
      cutoffAt: toIsoString(updated.cutoff_at),
      active: updated.is_open,
    };
  });
}
