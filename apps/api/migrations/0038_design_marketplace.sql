-- Design marketplace: sellers list and sell designs to other sellers
CREATE TABLE IF NOT EXISTS design_marketplace (
  id TEXT PRIMARY KEY,
  seller_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  category TEXT NOT NULL DEFAULT 'general',
  design_data TEXT NOT NULL,
  preview_image_url TEXT,
  preview_image_url_back TEXT,
  price INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  sales_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (seller_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_dm_status ON design_marketplace(status);
CREATE INDEX IF NOT EXISTS idx_dm_seller ON design_marketplace(seller_id);
CREATE INDEX IF NOT EXISTS idx_dm_category ON design_marketplace(category);

-- Purchase records
CREATE TABLE IF NOT EXISTS design_marketplace_purchases (
  id TEXT PRIMARY KEY,
  buyer_id TEXT NOT NULL,
  template_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  price_paid INTEGER NOT NULL DEFAULT 0,
  seller_earned INTEGER NOT NULL DEFAULT 0,
  platform_fee INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (buyer_id) REFERENCES users(id),
  FOREIGN KEY (template_id) REFERENCES design_marketplace(id),
  FOREIGN KEY (product_id) REFERENCES products(id)
);

-- Add source tracking to products table
ALTER TABLE products ADD COLUMN source TEXT NOT NULL DEFAULT 'original';
ALTER TABLE products ADD COLUMN source_template_id TEXT DEFAULT NULL;
