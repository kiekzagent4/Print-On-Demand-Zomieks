CREATE TABLE IF NOT EXISTS seller_assets (
  id TEXT PRIMARY KEY,
  seller_id TEXT NOT NULL,
  r2_key TEXT NOT NULL UNIQUE,
  file_name TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS storefront_templates (
  id TEXT PRIMARY KEY,
  seller_id TEXT NOT NULL,
  name TEXT NOT NULL,
  menu_json TEXT NOT NULL,
  banner_json TEXT NOT NULL,
  products_json TEXT NOT NULL,
  footer_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_seller_assets_seller_id ON seller_assets(seller_id);
CREATE INDEX IF NOT EXISTS idx_storefront_templates_seller_id ON storefront_templates(seller_id);
