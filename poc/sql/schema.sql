DROP SCHEMA IF EXISTS public CASCADE;
CREATE SCHEMA public;

CREATE TABLE settings (
  id bigint PRIMARY KEY CHECK (id = 1),
  online_hold_minutes integer NOT NULL CHECK (online_hold_minutes > 0),
  cod_hold_minutes integer NOT NULL CHECK (cod_hold_minutes > 0),
  discount_cap_paise bigint NOT NULL CHECK (discount_cap_paise >= 0),
  order_link_hours integer NOT NULL CHECK (order_link_hours > 0)
);

CREATE TABLE products (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug text NOT NULL UNIQUE
);

CREATE TABLE product_translations (
  product_id bigint NOT NULL REFERENCES products (id),
  locale text NOT NULL,
  name text NOT NULL,
  PRIMARY KEY (product_id, locale)
);

CREATE TABLE variants (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id bigint NOT NULL REFERENCES products (id),
  size_label text NOT NULL,
  price_paise bigint NOT NULL CHECK (price_paise >= 0),
  tax_rate_bps integer NOT NULL CHECK (tax_rate_bps >= 0),
  on_hand bigint NOT NULL DEFAULT 0 CHECK (on_hand >= 0),
  reserved bigint NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  committed bigint NOT NULL DEFAULT 0 CHECK (committed >= 0),
  CONSTRAINT sellable_non_negative CHECK (on_hand >= reserved + committed),
  UNIQUE (product_id, size_label)
);

CREATE TABLE combos (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name_en text NOT NULL,
  name_ta text,
  price_paise bigint NOT NULL CHECK (price_paise >= 0),
  tax_rate_bps integer NOT NULL CHECK (tax_rate_bps >= 0),
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE combo_components (
  combo_id bigint NOT NULL REFERENCES combos (id),
  variant_id bigint NOT NULL REFERENCES variants (id),
  quantity bigint NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (combo_id, variant_id)
);

CREATE INDEX combo_components_variant_idx ON combo_components (variant_id);

CREATE TABLE zones (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL UNIQUE,
  charge_paise bigint NOT NULL CHECK (charge_paise >= 0),
  free_above_paise bigint NOT NULL CHECK (free_above_paise >= 0)
);

CREATE TABLE localities (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  zone_id bigint NOT NULL REFERENCES zones (id),
  locality text NOT NULL,
  pin text NOT NULL
);

CREATE UNIQUE INDEX localities_place_idx ON localities (lower(locality), pin);
CREATE INDEX localities_zone_idx ON localities (zone_id);

CREATE TABLE slots (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL,
  capacity integer NOT NULL CHECK (capacity >= 0),
  cutoff_at timestamptz NOT NULL
);

CREATE TABLE coupons (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code text NOT NULL UNIQUE,
  discount_type text NOT NULL CHECK (discount_type IN ('percent', 'flat')),
  discount_value bigint NOT NULL CHECK (discount_value >= 0),
  min_eligible_paise bigint NOT NULL CHECK (min_eligible_paise >= 0),
  usage_limit integer NOT NULL CHECK (usage_limit >= 0),
  expires_at timestamptz,
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE ui_strings (
  string_key text NOT NULL,
  locale text NOT NULL,
  value text NOT NULL,
  PRIMARY KEY (string_key, locale)
);

CREATE TABLE orders (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  status text NOT NULL,
  payment_status text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('online', 'cod')),
  source text NOT NULL DEFAULT 'web',
  customer_name text NOT NULL,
  phone text NOT NULL,
  slot_id bigint NOT NULL REFERENCES slots (id),
  coupon_id bigint REFERENCES coupons (id),
  zone_id bigint NOT NULL REFERENCES zones (id),
  items_paise bigint NOT NULL CHECK (items_paise >= 0),
  discount_paise bigint NOT NULL CHECK (discount_paise >= 0),
  delivery_paise bigint NOT NULL CHECK (delivery_paise >= 0),
  tax_paise bigint NOT NULL CHECK (tax_paise >= 0),
  total_paise bigint NOT NULL CHECK (total_paise >= 0),
  needs_review boolean NOT NULL DEFAULT false,
  review_reason text,
  hold_kind text NOT NULL CHECK (hold_kind IN ('online', 'cod', 'none')),
  hold_until timestamptz,
  gateway_order_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX orders_slot_active_idx ON orders (slot_id) WHERE status <> 'Cancelled';
CREATE INDEX orders_coupon_active_idx ON orders (coupon_id) WHERE status <> 'Cancelled' AND coupon_id IS NOT NULL;
CREATE INDEX orders_phone_idx ON orders (phone);

CREATE TABLE order_lines (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id bigint NOT NULL REFERENCES orders (id),
  line_kind text NOT NULL CHECK (line_kind IN ('variant', 'combo')),
  variant_id bigint REFERENCES variants (id),
  combo_id bigint REFERENCES combos (id),
  name_en text NOT NULL,
  name_ta text,
  unit_price_paise bigint NOT NULL CHECK (unit_price_paise >= 0),
  quantity bigint NOT NULL CHECK (quantity > 0),
  discount_paise bigint NOT NULL CHECK (discount_paise >= 0),
  tax_paise bigint NOT NULL CHECK (tax_paise >= 0),
  tax_rate_bps integer NOT NULL CHECK (tax_rate_bps >= 0)
);

CREATE INDEX order_lines_order_idx ON order_lines (order_id);

CREATE TABLE order_line_components (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id bigint NOT NULL REFERENCES orders (id),
  order_line_id bigint NOT NULL REFERENCES order_lines (id),
  variant_id bigint NOT NULL REFERENCES variants (id),
  quantity bigint NOT NULL CHECK (quantity > 0)
);

CREATE INDEX order_line_components_order_idx ON order_line_components (order_id);
CREATE INDEX order_line_components_variant_idx ON order_line_components (variant_id);

CREATE TABLE order_tokens (
  order_id bigint PRIMARY KEY REFERENCES orders (id),
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL
);

CREATE TABLE payment_attempts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id bigint NOT NULL REFERENCES orders (id),
  gateway_order_id text,
  gateway_payment_id text UNIQUE,
  amount_paise bigint NOT NULL CHECK (amount_paise >= 0),
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX payment_attempts_order_idx ON payment_attempts (order_id);

CREATE TABLE webhook_events (
  event_id text PRIMARY KEY,
  gateway_payment_id text,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE gateway_effects (
  gateway_payment_id text NOT NULL,
  order_id bigint NOT NULL REFERENCES orders (id),
  effect text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (gateway_payment_id, effect)
);

CREATE TABLE extra_captures (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id bigint NOT NULL REFERENCES orders (id),
  gateway_payment_id text NOT NULL UNIQUE,
  amount_paise bigint NOT NULL CHECK (amount_paise >= 0),
  needs_refund boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE inventory_movements (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  variant_id bigint NOT NULL REFERENCES variants (id),
  movement_type text NOT NULL,
  quantity bigint NOT NULL CHECK (quantity > 0),
  reason text NOT NULL,
  actor text NOT NULL,
  order_id bigint REFERENCES orders (id),
  order_line_id bigint REFERENCES order_lines (id),
  on_hand_delta bigint NOT NULL,
  reserved_delta bigint NOT NULL,
  committed_delta bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX inventory_movements_variant_idx ON inventory_movements (variant_id);
CREATE INDEX inventory_movements_order_idx ON inventory_movements (order_id);

CREATE FUNCTION apply_inventory(
  p_variant_id bigint,
  p_type text,
  p_qty bigint,
  p_reason text,
  p_actor text,
  p_order_id bigint,
  p_order_line_id bigint
) RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_on_hand bigint;
  v_reserved bigint;
  v_committed bigint;
BEGIN
  IF p_qty IS NULL OR p_qty <= 0 THEN
    RAISE EXCEPTION 'quantity must be positive' USING ERRCODE = 'P0001';
  END IF;

  CASE p_type
    WHEN 'received' THEN
      v_on_hand := p_qty; v_reserved := 0; v_committed := 0;
    WHEN 'reserve' THEN
      v_on_hand := 0; v_reserved := p_qty; v_committed := 0;
    WHEN 'confirm' THEN
      v_on_hand := 0; v_reserved := -p_qty; v_committed := p_qty;
    WHEN 'release' THEN
      v_on_hand := 0; v_reserved := -p_qty; v_committed := 0;
    WHEN 'deliver' THEN
      v_on_hand := -p_qty; v_reserved := 0; v_committed := -p_qty;
    WHEN 'cancel_resaleable' THEN
      v_on_hand := 0; v_reserved := 0; v_committed := -p_qty;
    WHEN 'damage_committed' THEN
      v_on_hand := -p_qty; v_reserved := 0; v_committed := -p_qty;
    WHEN 'damage_sellable' THEN
      v_on_hand := -p_qty; v_reserved := 0; v_committed := 0;
    ELSE
      RAISE EXCEPTION 'unknown movement type %', p_type USING ERRCODE = 'P0001';
  END CASE;

  UPDATE variants
  SET on_hand = on_hand + v_on_hand,
      reserved = reserved + v_reserved,
      committed = committed + v_committed
  WHERE id = p_variant_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'variant % not found', p_variant_id USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO inventory_movements (
    variant_id, movement_type, quantity, reason, actor, order_id, order_line_id,
    on_hand_delta, reserved_delta, committed_delta
  ) VALUES (
    p_variant_id, p_type, p_qty, p_reason, p_actor, p_order_id, p_order_line_id,
    v_on_hand, v_reserved, v_committed
  );
END;
$$;
