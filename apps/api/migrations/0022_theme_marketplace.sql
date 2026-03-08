-- Theme marketplace: catalog of all themes (free + paid) and purchase tracking
-- ============================================================================

CREATE TABLE IF NOT EXISTS theme_catalog (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_free INTEGER NOT NULL DEFAULT 1,
  price_zar REAL NOT NULL DEFAULT 0,
  preview_gradient TEXT NOT NULL DEFAULT '',
  features_json TEXT DEFAULT '[]',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS seller_theme_purchases (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  seller_id TEXT NOT NULL,
  theme_id TEXT NOT NULL,
  amount_zar REAL NOT NULL,
  payment_provider TEXT DEFAULT 'ozow',
  payment_ref TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  purchased_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE,
  UNIQUE(seller_id, theme_id)
);

CREATE INDEX IF NOT EXISTS idx_stp_seller ON seller_theme_purchases(seller_id);
CREATE INDEX IF NOT EXISTS idx_stp_theme ON seller_theme_purchases(theme_id);

-- Paid theme configuration stored as JSON on seller
ALTER TABLE sellers ADD COLUMN paid_theme_config TEXT DEFAULT '{}';

-- Seed free themes
INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES
  ('starter',  'Starter',  'Clean and simple — great for new stores',       1, 0, 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', '[]', 1),
  ('bold',     'Bold',     'High contrast, eye-catching layout',            1, 0, 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)', '[]', 2),
  ('minimal',  'Minimal',  'Elegant whitespace-focused design',             1, 0, 'linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)', '[]', 3),
  ('vibrant',  'Vibrant',  'Colorful and energetic streetwear vibe',        1, 0, 'linear-gradient(135deg, #ffecd2 0%, #fcb69f 100%)', '[]', 4),
  ('luxury',   'Luxury',   'Premium dark theme with gold accents',          1, 0, 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #c9a84c 100%)', '[]', 5),
  ('retro',    'Retro',    'Vintage-inspired warm palette',                 1, 0, 'linear-gradient(135deg, #f4845f 0%, #f25c54 50%, #7b2d8e 100%)', '[]', 6),
  ('neon',     'Neon',     'Dark mode with electric neon glow',             1, 0, 'linear-gradient(135deg, #0d0d0d 0%, #1a0033 50%, #ff00ff 100%)', '[]', 7),
  ('earthy',   'Earthy',   'Natural tones, organic feel',                   1, 0, 'linear-gradient(135deg, #606c38 0%, #dda15e 100%)', '[]', 8),
  ('pastel',   'Pastel',   'Soft pastel colors, dreamy aesthetic',          1, 0, 'linear-gradient(135deg, #fbc2eb 0%, #a6c1ee 100%)', '[]', 9),
  ('tech',     'Tech',     'Clean tech startup look with mono font',        1, 0, 'linear-gradient(135deg, #0f172a 0%, #1e40af 100%)', '[]', 10);

-- Seed paid themes
INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES
  ('flash-drop',   'Flash Drop',   'Urgency-driven with real countdown timer',         0, 249, 'linear-gradient(135deg, #dc2626 0%, #f59e0b 100%)',  '["countdown","urgency-badges"]',           11),
  ('parallax-pro', 'Parallax Pro', 'Depth and motion with parallax scrolling',         0, 199, 'linear-gradient(135deg, #e0f2fe 0%, #7dd3fc 50%, #0284c7 100%)', '["parallax","scroll-animations"]', 12),
  ('social-proof', 'Social Proof', 'Trust-building with live purchase notifications',  0, 249, 'linear-gradient(135deg, #10b981 0%, #34d399 50%, #6ee7b7 100%)', '["social-toast","trust-badges"]',  13),
  ('spotlight',    'Spotlight',    'Cinematic featured product hero showcase',          0, 349, 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #f59e0b 100%)', '["featured-product","hover-zoom"]', 14),
  ('glassmorphic', 'Glassmorphic', 'Frosted glass cards with animated gradients',      0, 299, 'linear-gradient(135deg, #a855f7 0%, #ec4899 50%, #6366f1 100%)', '["glass-cards","animated-bg"]',    15),
  ('motion-grid',  'Motion Grid',  'Scroll-triggered animations on every element',     0, 199, 'linear-gradient(135deg, #1e293b 0%, #3b82f6 50%, #60a5fa 100%)', '["scroll-animations","stagger"]',  16),
  ('convert-pro',  'Convert Pro',  'Maximum conversion with urgency and social proof',  0, 499, 'linear-gradient(135deg, #f97316 0%, #dc2626 50%, #1e293b 100%)', '["conversion-bar","countdown","quick-add"]', 17),
  ('editorial',    'Editorial',    'Magazine-style layout with elegant typography',     0, 299, 'linear-gradient(135deg, #faf5ff 0%, #e9d5ff 50%, #7c3aed 100%)', '["magazine-layout","drop-caps"]',  18),
  ('streetwear',   'Streetwear',   'Urban drops with marquee ticker and bold hover',   0, 249, 'linear-gradient(135deg, #18181b 0%, #3f3f46 50%, #22d3ee 100%)', '["marquee","hover-invert","drop-badges"]', 19),
  ('seasonal',     'Seasonal',     'Animated particles and seasonal decorations',      0, 349, 'linear-gradient(135deg, #065f46 0%, #10b981 50%, #fbbf24 100%)', '["particles","seasonal-badge"]',   20);
