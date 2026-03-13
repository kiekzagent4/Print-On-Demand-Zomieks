-- 0036: Add columns that were commented out in earlier migrations (0013, 0014)
-- These ALTER TABLE statements are safe: SQLite will error if column already exists,
-- but wrangler will apply this migration exactly once.

ALTER TABLE seller_assets ADD COLUMN data_base64 TEXT;
ALTER TABLE products ADD COLUMN sellable_colors TEXT DEFAULT '["#FFFFFF","#1A1A1A"]';
ALTER TABLE products ADD COLUMN preview_color TEXT DEFAULT '#1A1A1A';
ALTER TABLE orders ADD COLUMN tshirt_color TEXT DEFAULT '#FFFFFF';
