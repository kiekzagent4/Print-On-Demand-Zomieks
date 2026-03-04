-- Migration 0007: Auth overhaul + store slugs + platform settings
-- Adds admin_users table, store_slug to sellers, configurable platform settings,
-- page_views and checkout_events for analytics tracking.

-- Admin users (separate from sellers, secret login at /admin/login)
CREATE TABLE IF NOT EXISTS admin_users (
  id         TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  email      TEXT NOT NULL UNIQUE,
  passphrase TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Seed a default admin (passphrase: "zomieks-admin-2026")
INSERT OR IGNORE INTO admin_users (id, email, passphrase)
VALUES ('admin-root', 'admin@zomieks.co.za', 'zomieks-admin-2026');

-- Add store_slug column to sellers (unique subdomain slug)
ALTER TABLE sellers ADD COLUMN store_slug TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_sellers_store_slug ON sellers(store_slug);
ALTER TABLE sellers ADD COLUMN name TEXT DEFAULT '';

-- Platform-wide settings (admin-configurable)
CREATE TABLE IF NOT EXISTS platform_settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Default settings
INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('hold_period_days', '7');
INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('platform_fee_percent', '15');
INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('withdrawal_min_zar', '100');

-- Analytics: page views tracking
CREATE TABLE IF NOT EXISTS page_views (
  id         TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  seller_id  TEXT,
  path       TEXT NOT NULL,
  session_id TEXT,
  referrer   TEXT,
  viewed_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_page_views_seller ON page_views(seller_id, viewed_at);
CREATE INDEX IF NOT EXISTS idx_page_views_date ON page_views(viewed_at);

-- Analytics: checkout funnel events
CREATE TABLE IF NOT EXISTS checkout_events (
  id         TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  order_id   TEXT,
  seller_id  TEXT,
  event_type TEXT NOT NULL CHECK(event_type IN ('started', 'completed', 'abandoned')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_checkout_events_seller ON checkout_events(seller_id, created_at);
CREATE INDEX IF NOT EXISTS idx_checkout_events_type ON checkout_events(event_type, created_at);

-- Expand storefront_settings with theme data
ALTER TABLE storefront_settings ADD COLUMN logo_url TEXT;
ALTER TABLE storefront_settings ADD COLUMN primary_color TEXT DEFAULT '#4f46e5';
ALTER TABLE storefront_settings ADD COLUMN secondary_color TEXT DEFAULT '#7c3aed';
ALTER TABLE storefront_settings ADD COLUMN font_family TEXT DEFAULT 'Inter';
ALTER TABLE storefront_settings ADD COLUMN template_id TEXT DEFAULT 'starter';
