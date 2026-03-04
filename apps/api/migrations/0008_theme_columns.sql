-- Migration 0008: Add theme columns to sellers table
-- These columns are needed by GET/PUT /seller/theme and GET /stores/:sellerId
-- Previously they were incorrectly added to storefront_settings in 0007

ALTER TABLE sellers ADD COLUMN logo_url TEXT;
ALTER TABLE sellers ADD COLUMN primary_color TEXT DEFAULT '#4f46e5';
ALTER TABLE sellers ADD COLUMN secondary_color TEXT DEFAULT '#7c3aed';
ALTER TABLE sellers ADD COLUMN font_family TEXT DEFAULT 'Inter';
ALTER TABLE sellers ADD COLUMN template_id TEXT DEFAULT 'starter';
ALTER TABLE sellers ADD COLUMN gradient_enabled INTEGER DEFAULT 1;
ALTER TABLE sellers ADD COLUMN background_pattern TEXT DEFAULT '';
ALTER TABLE sellers ADD COLUMN hero_subtitle TEXT DEFAULT '';
ALTER TABLE sellers ADD COLUMN hero_cta_text TEXT DEFAULT 'Shop Now';
ALTER TABLE sellers ADD COLUMN products_title TEXT DEFAULT 'Products';
ALTER TABLE sellers ADD COLUMN favicon_url TEXT;
ALTER TABLE sellers ADD COLUMN seo_description TEXT DEFAULT '';
ALTER TABLE sellers ADD COLUMN og_image_url TEXT;

-- Platform policies (admin-managed, shown on all stores)
CREATE TABLE IF NOT EXISTS platform_policies (
  id         TEXT PRIMARY KEY DEFAULT 'default',
  privacy_policy TEXT NOT NULL DEFAULT '',
  terms_conditions TEXT NOT NULL DEFAULT '',
  refund_policy TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO platform_policies (id) VALUES ('default');

-- Audit log for admin actions
CREATE TABLE IF NOT EXISTS audit_log (
  id         TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  admin_id   TEXT NOT NULL,
  action     TEXT NOT NULL,
  target_type TEXT,
  target_id  TEXT,
  details    TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_audit_log_date ON audit_log(created_at);
