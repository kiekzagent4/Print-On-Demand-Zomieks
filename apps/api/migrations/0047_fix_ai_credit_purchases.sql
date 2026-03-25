-- 0047: Add missing columns to ai_credit_purchases
-- The webhook handler references pack_id and paid_at which were not in the original schema
ALTER TABLE ai_credit_purchases ADD COLUMN pack_id TEXT DEFAULT NULL;
ALTER TABLE ai_credit_purchases ADD COLUMN paid_at TEXT DEFAULT NULL;
