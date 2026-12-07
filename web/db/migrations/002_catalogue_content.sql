ALTER TABLE products ADD COLUMN IF NOT EXISTS category_slug text;
ALTER TABLE products ADD COLUMN IF NOT EXISTS image_path text;

ALTER TABLE product_translations ADD COLUMN IF NOT EXISTS summary text;
ALTER TABLE product_translations ADD COLUMN IF NOT EXISTS ingredients text;
ALTER TABLE product_translations ADD COLUMN IF NOT EXISTS salt_note text;
ALTER TABLE product_translations ADD COLUMN IF NOT EXISTS shelf_life text;
ALTER TABLE product_translations ADD COLUMN IF NOT EXISTS how_to_prepare text;
ALTER TABLE product_translations ADD COLUMN IF NOT EXISTS packing_notes text;
ALTER TABLE product_translations ADD COLUMN IF NOT EXISTS label text;

ALTER TABLE combos ADD COLUMN IF NOT EXISTS image_path text;
ALTER TABLE combo_translations ADD COLUMN IF NOT EXISTS summary text;

ALTER TABLE settings ADD COLUMN IF NOT EXISTS brand_name text NOT NULL DEFAULT 'Kumari Fish Market';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS address text NOT NULL DEFAULT '';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS phone_display text NOT NULL DEFAULT '';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS whatsapp_e164 text NOT NULL DEFAULT '';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS order_hours text NOT NULL DEFAULT '';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS fssai text NOT NULL DEFAULT '';
