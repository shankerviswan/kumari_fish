ALTER TABLE settings
  ADD COLUMN IF NOT EXISTS courier_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS courier_charge_paise bigint NOT NULL DEFAULT 9900 CHECK (courier_charge_paise >= 0),
  ADD COLUMN IF NOT EXISTS courier_free_above_paise bigint NOT NULL DEFAULT 120000 CHECK (courier_free_above_paise >= 0),
  ADD COLUMN IF NOT EXISTS courier_eta_text text NOT NULL DEFAULT 'Orders before 2 PM dispatch same day · 3–5 working days';

ALTER TABLE orders
  ALTER COLUMN slot_id DROP NOT NULL,
  ALTER COLUMN zone_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS delivery_mode text NOT NULL DEFAULT 'local' CHECK (delivery_mode IN ('local', 'courier')),
  ADD COLUMN IF NOT EXISTS delivery_city text,
  ADD COLUMN IF NOT EXISTS delivery_state text,
  ADD COLUMN IF NOT EXISTS tracking_partner text,
  ADD COLUMN IF NOT EXISTS tracking_number text;

ALTER TABLE orders
  DROP CONSTRAINT IF EXISTS orders_delivery_mode_refs_chk,
  ADD CONSTRAINT orders_delivery_mode_refs_chk CHECK (
    (delivery_mode = 'local' AND slot_id IS NOT NULL AND zone_id IS NOT NULL)
    OR (delivery_mode = 'courier')
  );

ALTER TABLE orders
  DROP CONSTRAINT IF EXISTS orders_courier_online_only_chk,
  ADD CONSTRAINT orders_courier_online_only_chk CHECK (
    delivery_mode <> 'courier' OR channel = 'online'
  );
