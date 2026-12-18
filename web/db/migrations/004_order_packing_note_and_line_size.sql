ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS packing_note text;

ALTER TABLE order_lines
  ADD COLUMN IF NOT EXISTS size_label text;
