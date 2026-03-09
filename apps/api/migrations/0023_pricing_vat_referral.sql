-- 0023: Pricing model fixes, VAT, shipping, referral improvements, notifications

-- 1. VAT + shipping tracking on orders
ALTER TABLE orders ADD COLUMN vat_amount REAL NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN shipping_amount REAL NOT NULL DEFAULT 0;

-- 2. Hold-period balance release tracking
ALTER TABLE orders ADD COLUMN balance_released INTEGER NOT NULL DEFAULT 0;

-- 3. Track which seller was referred by which code at registration
ALTER TABLE sellers ADD COLUMN referred_by_code TEXT DEFAULT NULL;

-- 4. Referral commissions ledger (tracks every commission paid)
CREATE TABLE IF NOT EXISTS referral_commissions (
  id TEXT PRIMARY KEY,
  referrer_seller_id TEXT NOT NULL,
  referred_seller_id TEXT NOT NULL,
  order_id TEXT NOT NULL,
  sale_amount REAL NOT NULL,
  commission_amount REAL NOT NULL,
  referral_code TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (referrer_seller_id) REFERENCES sellers(id),
  FOREIGN KEY (referred_seller_id) REFERENCES sellers(id),
  FOREIGN KEY (order_id) REFERENCES orders(id)
);
CREATE INDEX IF NOT EXISTS idx_ref_comm_referrer ON referral_commissions(referrer_seller_id);
CREATE INDEX IF NOT EXISTS idx_ref_comm_referred ON referral_commissions(referred_seller_id);

-- 5. Platform settings for shipping, VAT, base price
INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('shipping_flat_zar', '100');
INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('vat_rate_percent', '15');
INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('base_price_zar', '231');

-- 6. Notifications table
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  seller_id TEXT NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  read INTEGER NOT NULL DEFAULT 0,
  metadata_json TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_notifications_seller ON notifications(seller_id);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON notifications(seller_id, read);
