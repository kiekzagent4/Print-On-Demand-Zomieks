-- Migration 0013: Add data_base64 column for dev-mode asset storage
-- When R2 is not available, image data is stored as base64 in this column
-- ALTER TABLE seller_assets ADD COLUMN data_base64 TEXT;
SELECT 1;
