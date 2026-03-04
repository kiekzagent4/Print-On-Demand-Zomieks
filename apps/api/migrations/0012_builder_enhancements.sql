-- 0012: Website Builder Enhancements
-- Adds menu_style, footer_style, footer_tagline, card_style, card_shadow, banner_overlay to sellers
-- Creates storefront_audit_log table

-- New theme columns on sellers
ALTER TABLE sellers ADD COLUMN menu_style TEXT NOT NULL DEFAULT 'default';
ALTER TABLE sellers ADD COLUMN footer_style TEXT NOT NULL DEFAULT 'classic';
ALTER TABLE sellers ADD COLUMN footer_tagline TEXT NOT NULL DEFAULT '';
ALTER TABLE sellers ADD COLUMN card_style TEXT NOT NULL DEFAULT 'rounded';
ALTER TABLE sellers ADD COLUMN card_shadow TEXT NOT NULL DEFAULT 'medium';
ALTER TABLE sellers ADD COLUMN banner_overlay REAL NOT NULL DEFAULT 0.0;

-- Storefront audit log
CREATE TABLE IF NOT EXISTS storefront_audit_log (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  seller_id TEXT NOT NULL,
  action TEXT NOT NULL,
  details TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (seller_id) REFERENCES sellers(id)
);

CREATE INDEX IF NOT EXISTS idx_storefront_audit_seller ON storefront_audit_log(seller_id);
CREATE INDEX IF NOT EXISTS idx_storefront_audit_created ON storefront_audit_log(created_at);
