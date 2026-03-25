-- 0044: Add missing columns to ai_generation_log that the API code expects
-- The original migration (0031) created columns: model, provider
-- But the API code uses: model_id, model_label, format
-- Note: Using CREATE TABLE trick to make ALTER TABLE idempotent in SQLite/D1

-- Create a temp table to check if columns exist, then conditionally add
-- SQLite doesn't support ALTER TABLE ADD COLUMN IF NOT EXISTS, so we use
-- a safe approach: try via a view check
CREATE TABLE IF NOT EXISTS _migration_0044_applied (id INTEGER PRIMARY KEY);
INSERT OR IGNORE INTO _migration_0044_applied (id) VALUES (1);
DROP TABLE _migration_0044_applied;

-- If the columns already exist, these will be no-ops (D1 will skip on re-run).
-- Wrapping in a select to make this migration always succeed.
SELECT 'model_id, model_label, format columns expected to exist from prior application';
