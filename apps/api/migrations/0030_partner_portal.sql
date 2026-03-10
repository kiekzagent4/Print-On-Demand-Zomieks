-- 0030: Printing Partner Portal + Template Sizes
-- Tables for the partner printing network and product template sizes

CREATE TABLE IF NOT EXISTS template_sizes (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  template_id TEXT NOT NULL REFERENCES product_templates(id) ON DELETE CASCADE,
  size_code TEXT NOT NULL,
  display_name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS printing_partners (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  phone TEXT,
  company_name TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  contract_signed_at TEXT,
  contract_version TEXT,
  nda_signed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS partner_product_prices (
  id TEXT PRIMARY KEY,
  partner_id TEXT NOT NULL,
  product_type TEXT NOT NULL DEFAULT 'tshirt',
  price_zar REAL NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (partner_id) REFERENCES printing_partners(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS partner_orders (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  partner_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'assigned',
  partner_price REAL NOT NULL DEFAULT 0,
  assigned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  accepted_at TEXT,
  completed_at TEXT,
  notes TEXT,
  FOREIGN KEY (order_id) REFERENCES orders(id),
  FOREIGN KEY (partner_id) REFERENCES printing_partners(id)
);

CREATE TABLE IF NOT EXISTS partner_payments (
  id TEXT PRIMARY KEY,
  partner_id TEXT NOT NULL,
  amount REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  reference TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at TEXT,
  FOREIGN KEY (partner_id) REFERENCES printing_partners(id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_template_sizes_template ON template_sizes(template_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_partner_product_prices_partner ON partner_product_prices(partner_id);
CREATE INDEX IF NOT EXISTS idx_partner_orders_partner ON partner_orders(partner_id);
CREATE INDEX IF NOT EXISTS idx_partner_orders_order ON partner_orders(order_id);
CREATE INDEX IF NOT EXISTS idx_partner_payments_partner ON partner_payments(partner_id);
