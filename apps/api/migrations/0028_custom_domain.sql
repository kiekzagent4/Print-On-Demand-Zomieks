-- Custom domain support for Pro plan sellers
ALTER TABLE sellers ADD COLUMN custom_domain TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_sellers_custom_domain ON sellers(custom_domain) WHERE custom_domain IS NOT NULL;
