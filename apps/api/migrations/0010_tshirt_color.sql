-- Migration 0010: Add explicit tshirt_color column to products
-- Previously colour was only stored inside the design_text JSON blob.
-- Adding a dedicated column makes it queryable and future-proof.
-- Only Black and White are supported as of this migration.

ALTER TABLE products ADD COLUMN tshirt_color TEXT NOT NULL DEFAULT 'White';
