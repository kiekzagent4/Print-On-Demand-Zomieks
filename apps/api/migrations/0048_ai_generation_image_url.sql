-- Add image_url column to store R2 URLs for generated images
ALTER TABLE ai_generation_log ADD COLUMN image_url TEXT DEFAULT NULL;
