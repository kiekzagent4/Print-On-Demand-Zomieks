-- 0044: Add missing columns to ai_generation_log that the API code expects
-- The original migration (0031) created columns: model, provider
-- But the API code uses: model_id, model_label, format
ALTER TABLE ai_generation_log ADD COLUMN model_id TEXT NOT NULL DEFAULT '';
ALTER TABLE ai_generation_log ADD COLUMN model_label TEXT NOT NULL DEFAULT '';
ALTER TABLE ai_generation_log ADD COLUMN format TEXT NOT NULL DEFAULT 'png';
