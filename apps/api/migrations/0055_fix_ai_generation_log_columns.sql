-- 0055: Fix AI generation log columns
-- Migration 0044 was non-functional (no-op). The ai_generation_log table
-- (created in 0031) has 'model' and 'provider' but the API code writes to
-- model_id, model_label, format, image_url columns that were never created.

ALTER TABLE ai_generation_log ADD COLUMN model_id TEXT DEFAULT '';
ALTER TABLE ai_generation_log ADD COLUMN model_label TEXT DEFAULT '';
ALTER TABLE ai_generation_log ADD COLUMN format TEXT DEFAULT 'png';
ALTER TABLE ai_generation_log ADD COLUMN image_url TEXT DEFAULT NULL;
