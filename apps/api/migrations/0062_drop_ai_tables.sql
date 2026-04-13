-- 0062_drop_ai_tables — Retire the AI generation feature.
--
-- Drops the three AI-related tables introduced by:
--   0031_ai_credits.sql                 (initial AI credit system)
--   0044_fix_ai_generation_log_columns  (column adds)
--   0047_fix_ai_credit_purchases        (column adds)
--   0048_ai_generation_image_url        (image_url column)
--   0055_fix_ai_generation_log_columns  (further columns)
--
-- The AI feature has been completely removed from the application
-- (services, frontend pages, design-tool panel). Auto-migrate.ts no
-- longer recreates these tables, and all code references to them have
-- been removed. This migration cleans up the persisted state.
--
-- Indexes are dropped automatically when their table is dropped, but we
-- DROP IF EXISTS them explicitly first for clarity / older SQLite forks.

DROP INDEX IF EXISTS idx_ai_gen_log_seller;
DROP INDEX IF EXISTS idx_ai_credit_purchases_seller;

DROP TABLE IF EXISTS ai_generation_log;
DROP TABLE IF EXISTS ai_credit_purchases;
DROP TABLE IF EXISTS seller_ai_credits;
