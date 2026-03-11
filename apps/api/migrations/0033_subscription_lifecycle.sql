-- Subscription lifecycle: preserve seller data across downgrade/upgrade cycles

-- Track which products were auto-drafted by the system on subscription expiry
-- so they can be auto-restored on renewal (without touching manually-drafted products).
ALTER TABLE products ADD COLUMN auto_drafted_at TEXT;

-- Soft-disable custom domain on expiry without losing the configured value.
-- On renewal, flip back to 0 to re-enable instantly.
ALTER TABLE sellers ADD COLUMN custom_domain_disabled INTEGER DEFAULT 0;

-- Save the premium theme when subscription expires so it can be restored on renewal.
-- While expired, the storefront reverts to 'starter' (free theme).
ALTER TABLE sellers ADD COLUMN saved_template_id TEXT;

-- Custom domain is now a paid add-on (one-time purchase).
-- Tracks whether the seller has purchased domain access.
ALTER TABLE sellers ADD COLUMN custom_domain_purchased INTEGER DEFAULT 0;

-- Custom domain pricing stored in platform_config (admin-configurable).
CREATE TABLE IF NOT EXISTS platform_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT OR IGNORE INTO platform_config (key, value) VALUES ('custom_domain_price_zar', '199');
