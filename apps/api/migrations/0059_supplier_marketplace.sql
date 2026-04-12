-- 0059: Supplier Selection Marketplace
-- Transforms the platform from single-fulfillment to a multi-supplier marketplace.
-- Partners become visible brands with logos, ratings, custom pricing, templates, and shipping.

-- Partner public profiles (branding, ratings, location)
CREATE TABLE IF NOT EXISTS partner_profiles (
  partner_id TEXT PRIMARY KEY REFERENCES printing_partners(id) ON DELETE CASCADE,
  logo_url TEXT,
  banner_url TEXT,
  description TEXT,
  short_bio TEXT,
  location_city TEXT,
  location_province TEXT,
  website_url TEXT,
  avg_rating REAL DEFAULT 0,
  review_count INTEGER DEFAULT 0,
  avg_fulfillment_days REAL DEFAULT 5,
  quality_tier TEXT NOT NULL DEFAULT 'standard' CHECK(quality_tier IN ('budget','standard','premium')),
  min_order_quantity INTEGER NOT NULL DEFAULT 1,
  max_daily_capacity INTEGER,
  featured INTEGER NOT NULL DEFAULT 0,
  profile_completed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Partner-specific product template offerings (junction: partner + template + price)
CREATE TABLE IF NOT EXISTS partner_templates (
  id TEXT PRIMARY KEY,
  partner_id TEXT NOT NULL REFERENCES printing_partners(id) ON DELETE CASCADE,
  base_template_id TEXT REFERENCES product_templates(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'tshirt',
  partner_price_zar REAL NOT NULL,
  shipping_price_zar REAL NOT NULL DEFAULT 80,
  estimated_days INTEGER NOT NULL DEFAULT 5,
  is_active INTEGER NOT NULL DEFAULT 1,
  is_approved INTEGER NOT NULL DEFAULT 0,
  quality_notes TEXT,
  min_order_qty INTEGER NOT NULL DEFAULT 1,
  canvas_width INTEGER NOT NULL DEFAULT 500,
  canvas_height INTEGER NOT NULL DEFAULT 600,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_partner_templates_partner ON partner_templates(partner_id);
CREATE INDEX IF NOT EXISTS idx_partner_templates_base ON partner_templates(base_template_id);
CREATE INDEX IF NOT EXISTS idx_partner_templates_category ON partner_templates(category, is_active, is_approved);

-- Partner-defined views per template (front, back, sleeves, hood, pocket, etc.)
CREATE TABLE IF NOT EXISTS partner_template_views (
  id TEXT PRIMARY KEY,
  partner_template_id TEXT NOT NULL REFERENCES partner_templates(id) ON DELETE CASCADE,
  view_name TEXT NOT NULL,
  mockup_url TEXT NOT NULL,
  safezone_json TEXT,
  garment_outline_json TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ptv_partner_template ON partner_template_views(partner_template_id);

-- Partner color palettes per template
CREATE TABLE IF NOT EXISTS partner_template_colors (
  id TEXT PRIMARY KEY,
  partner_template_id TEXT NOT NULL REFERENCES partner_templates(id) ON DELETE CASCADE,
  color_name TEXT NOT NULL,
  hex_code TEXT NOT NULL,
  texture_url TEXT,
  in_stock INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ptc_partner_template ON partner_template_colors(partner_template_id);

-- Partner sizes per template (with optional price adjustments)
CREATE TABLE IF NOT EXISTS partner_template_sizes (
  id TEXT PRIMARY KEY,
  partner_template_id TEXT NOT NULL REFERENCES partner_templates(id) ON DELETE CASCADE,
  size_code TEXT NOT NULL,
  display_name TEXT NOT NULL,
  price_adjustment_zar REAL NOT NULL DEFAULT 0,
  in_stock INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_pts_partner_template ON partner_template_sizes(partner_template_id);

-- Seller reviews of printing partners
CREATE TABLE IF NOT EXISTS partner_reviews (
  id TEXT PRIMARY KEY,
  partner_id TEXT NOT NULL REFERENCES printing_partners(id) ON DELETE CASCADE,
  seller_id TEXT NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  order_id TEXT REFERENCES orders(id),
  rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
  quality_rating INTEGER CHECK(quality_rating BETWEEN 1 AND 5),
  speed_rating INTEGER CHECK(speed_rating BETWEEN 1 AND 5),
  comment TEXT,
  is_verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(order_id)
);
CREATE INDEX IF NOT EXISTS idx_partner_reviews_partner ON partner_reviews(partner_id);

-- Per-category pricing rules (hybrid model: fixed fee + commission)
CREATE TABLE IF NOT EXISTS category_pricing_rules (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL UNIQUE,
  base_fee_zar REAL NOT NULL DEFAULT 15,
  commission_percent REAL NOT NULL DEFAULT 3,
  seller_fee_percent REAL NOT NULL DEFAULT 10,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Link products to chosen partner
ALTER TABLE products ADD COLUMN partner_id TEXT DEFAULT NULL;
ALTER TABLE products ADD COLUMN partner_template_id TEXT DEFAULT NULL;

-- Store partner on orders for auto-assignment
ALTER TABLE orders ADD COLUMN partner_id TEXT DEFAULT NULL;
ALTER TABLE orders ADD COLUMN partner_template_id TEXT DEFAULT NULL;
ALTER TABLE orders ADD COLUMN partner_price_at_order REAL DEFAULT NULL;
ALTER TABLE orders ADD COLUMN order_group_id TEXT DEFAULT NULL;

-- Partner capability flags
ALTER TABLE printing_partners ADD COLUMN can_create_templates INTEGER NOT NULL DEFAULT 0;
ALTER TABLE printing_partners ADD COLUMN commission_rate_override REAL DEFAULT NULL;
