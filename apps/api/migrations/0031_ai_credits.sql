-- 0031: AI Credit System + Paid Templates
-- Seller AI credit balances
CREATE TABLE IF NOT EXISTS seller_ai_credits (
  seller_id TEXT PRIMARY KEY,
  balance INTEGER NOT NULL DEFAULT 0,
  free_monthly_balance INTEGER NOT NULL DEFAULT 0,
  free_monthly_reset_at TEXT,
  total_purchased INTEGER NOT NULL DEFAULT 0,
  total_used INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (seller_id) REFERENCES sellers(id)
);

-- AI generation usage log
CREATE TABLE IF NOT EXISTS ai_generation_log (
  id TEXT PRIMARY KEY,
  seller_id TEXT NOT NULL,
  model TEXT NOT NULL,
  provider TEXT NOT NULL,
  prompt TEXT NOT NULL,
  credits_used INTEGER NOT NULL,
  cost_usd REAL NOT NULL,
  cost_zar REAL NOT NULL,
  image_width INTEGER,
  image_height INTEGER,
  quality TEXT,
  status TEXT NOT NULL DEFAULT 'completed',
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (seller_id) REFERENCES sellers(id)
);

-- Credit purchase records
CREATE TABLE IF NOT EXISTS ai_credit_purchases (
  id TEXT PRIMARY KEY,
  seller_id TEXT NOT NULL,
  pack_name TEXT NOT NULL,
  credits INTEGER NOT NULL,
  amount_zar REAL NOT NULL,
  payment_ref TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  purchased_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (seller_id) REFERENCES sellers(id)
);

-- Paid template purchases
CREATE TABLE IF NOT EXISTS seller_template_purchases (
  id TEXT PRIMARY KEY,
  seller_id TEXT NOT NULL,
  template_id TEXT NOT NULL,
  amount_zar REAL NOT NULL,
  payment_ref TEXT,
  status TEXT NOT NULL DEFAULT 'paid',
  purchased_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (seller_id) REFERENCES sellers(id),
  FOREIGN KEY (template_id) REFERENCES product_templates(id),
  UNIQUE(seller_id, template_id)
);

-- Add paid columns to product_templates
ALTER TABLE product_templates ADD COLUMN is_free INTEGER NOT NULL DEFAULT 1;
ALTER TABLE product_templates ADD COLUMN price_zar REAL DEFAULT NULL;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_ai_gen_log_seller ON ai_generation_log(seller_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ai_credit_purchases_seller ON ai_credit_purchases(seller_id);
CREATE INDEX IF NOT EXISTS idx_seller_template_purchases_seller ON seller_template_purchases(seller_id);
CREATE INDEX IF NOT EXISTS idx_seller_template_purchases_template ON seller_template_purchases(template_id);
