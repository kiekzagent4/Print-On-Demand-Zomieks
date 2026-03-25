-- AI favorites: sellers can bookmark generated designs for reuse
CREATE TABLE IF NOT EXISTS ai_favorites (
  id TEXT PRIMARY KEY,
  seller_id TEXT NOT NULL,
  prompt TEXT NOT NULL,
  model_id TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (seller_id) REFERENCES sellers(id)
);

CREATE INDEX IF NOT EXISTS idx_ai_favorites_seller ON ai_favorites(seller_id);
