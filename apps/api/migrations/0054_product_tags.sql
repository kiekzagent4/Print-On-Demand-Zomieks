-- Product tags for search/SEO discoverability
ALTER TABLE products ADD COLUMN tags TEXT DEFAULT '[]';
-- Stores JSON array of tag strings, e.g. '["streetwear","vintage","summer"]'
