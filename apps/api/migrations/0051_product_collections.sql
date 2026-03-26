-- Product Collections: sellers organize products into named groups
CREATE TABLE IF NOT EXISTS product_collections (
  id TEXT PRIMARY KEY,
  seller_id TEXT NOT NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  description TEXT DEFAULT '',
  sort_order INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(seller_id, slug)
);

CREATE TABLE IF NOT EXISTS product_collection_items (
  id TEXT PRIMARY KEY,
  collection_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  sort_order INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(collection_id, product_id),
  FOREIGN KEY (collection_id) REFERENCES product_collections(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_collections_seller ON product_collections(seller_id);
CREATE INDEX IF NOT EXISTS idx_collection_items_collection ON product_collection_items(collection_id);
CREATE INDEX IF NOT EXISTS idx_collection_items_product ON product_collection_items(product_id);
