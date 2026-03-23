-- Design Hub enhanced features: wishlist, collections, views tracking, tags, drafts

-- Wishlist / saved designs
CREATE TABLE IF NOT EXISTS design_marketplace_wishlist (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  seller_id TEXT NOT NULL,
  design_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(seller_id, design_id)
);

-- Design collections / bundles
CREATE TABLE IF NOT EXISTS design_collections (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  seller_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  price INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS design_collection_items (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  collection_id TEXT NOT NULL,
  design_id TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE(collection_id, design_id)
);

-- Views tracking for analytics
CREATE TABLE IF NOT EXISTS design_marketplace_views (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  design_id TEXT NOT NULL,
  viewer_id TEXT,
  ip_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_dm_views_design ON design_marketplace_views(design_id);
CREATE INDEX IF NOT EXISTS idx_dm_views_date ON design_marketplace_views(created_at);

-- Add columns to design_marketplace for new features
ALTER TABLE design_marketplace ADD COLUMN tags TEXT DEFAULT '';
ALTER TABLE design_marketplace ADD COLUMN view_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE design_marketplace ADD COLUMN total_revenue INTEGER NOT NULL DEFAULT 0;
ALTER TABLE design_marketplace ADD COLUMN seller_bio TEXT DEFAULT '';
