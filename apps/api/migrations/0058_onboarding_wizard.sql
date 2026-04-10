-- Seller onboarding wizard progress tracking
ALTER TABLE sellers ADD COLUMN onboarding_step INTEGER DEFAULT 0;
ALTER TABLE sellers ADD COLUMN onboarding_completed_at TEXT DEFAULT NULL;
