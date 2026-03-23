-- Fix: design_marketplace and design_marketplace_purchases had foreign keys
-- referencing non-existent "users" table. Correct to "sellers".

PRAGMA foreign_keys = OFF;

-- Recreate design_marketplace with correct FK
CREATE TABLE IF NOT EXISTS design_marketplace_new (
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
  FOREIGN KEY (seller_id) REFERENCES sellers(id)
);

INSERT INTO design_marketplace_new SELECT * FROM design_marketplace;
DROP TABLE design_marketplace;
ALTER TABLE design_marketplace_new RENAME TO design_marketplace;

CREATE INDEX IF NOT EXISTS idx_dm_status ON design_marketplace(status);
CREATE INDEX IF NOT EXISTS idx_dm_seller ON design_marketplace(seller_id);
CREATE INDEX IF NOT EXISTS idx_dm_category ON design_marketplace(category);

-- Recreate design_marketplace_purchases with correct FK
CREATE TABLE IF NOT EXISTS design_marketplace_purchases_new (
  id TEXT PRIMARY KEY,
  buyer_id TEXT NOT NULL,
  template_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  price_paid INTEGER NOT NULL DEFAULT 0,
  seller_earned INTEGER NOT NULL DEFAULT 0,
  platform_fee INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (buyer_id) REFERENCES sellers(id),
  FOREIGN KEY (template_id) REFERENCES design_marketplace(id),
  FOREIGN KEY (product_id) REFERENCES products(id)
);

INSERT INTO design_marketplace_purchases_new SELECT * FROM design_marketplace_purchases;
DROP TABLE design_marketplace_purchases;
ALTER TABLE design_marketplace_purchases_new RENAME TO design_marketplace_purchases;

PRAGMA foreign_keys = ON;
