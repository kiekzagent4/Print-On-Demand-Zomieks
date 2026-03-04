-- =================================================================
--  Zomieks POD — Local Development Seed
--  Run:  npm run db:seed   (from apps/api or repo root)
-- =================================================================
-- Supported shirt colors: White (#FFFFFF) and Black (#1A1A1A) only.
-- =================================================================

-- ---------------------------------------------------------------
-- Demo seller account  (password: "seller123")
-- password_hash is left NULL — auto-hashed on first login
-- ---------------------------------------------------------------
INSERT OR IGNORE INTO sellers (id, email, role, store_slug, name, created_at)
VALUES (
  'seed-seller-001',
  'demo@zomieks.co.za',
  'seller',
  'demo-store',
  'Demo Store',
  '2026-01-01T08:00:00Z'
);

-- Store the PLAINTEXT password temporarily for auto-migration on first login.
-- The login handler will hash it and clear the plaintext column.
UPDATE sellers SET password_hash = NULL WHERE id = 'seed-seller-001';

-- Set seller theme columns
UPDATE sellers SET
  primary_color = '#7b2cbf',
  secondary_color = '#5a189a',
  font_family = 'Inter',
  template_id = 'starter',
  gradient_enabled = 1,
  hero_subtitle = 'Premium Black & White tees, made to order in South Africa.',
  hero_cta_text = 'Shop Now',
  products_title = 'Our Collection'
WHERE id = 'seed-seller-001';

-- Seller balance record
INSERT OR IGNORE INTO seller_balances (seller_id, available_amount, pending_amount)
VALUES ('seed-seller-001', 1250.00, 350.00);

-- KYC
INSERT OR IGNORE INTO kyc_profiles (seller_id, status)
VALUES ('seed-seller-001', 'verified');

-- ---------------------------------------------------------------
-- Storefront settings for the demo seller
-- ---------------------------------------------------------------
INSERT OR IGNORE INTO storefront_settings (
  seller_id, menu_json, banner_json, products_json, footer_json,
  template_id, primary_color, secondary_color, font_family
) VALUES (
  'seed-seller-001',
  '{"title":"The Monochrome Collective","links":["Home","Products","Track Order"]}',
  '{"heading":"Bold prints. Two colours. Endless style.","imageUrl":null}',
  '{"layout":"grid","showReviews":false}',
  '{"trackOrderEnabled":true,"socialLinks":[],"layoutBgColor":"#111827","layoutTextColor":"#ffffff"}',
  'starter',
  '#7b2cbf',
  '#5a189a',
  'Inter'
);

-- ---------------------------------------------------------------
-- Products — only White and Black shirts
-- ---------------------------------------------------------------

-- 1. Classic White Logo Tee
INSERT OR IGNORE INTO products (
  id, seller_id, name, base_price, markup,
  design_text, design_image_url, tshirt_color, status, created_at, updated_at
) VALUES (
  'prod-seed-white-01',
  'seed-seller-001',
  'Classic White Logo Tee',
  120.00, 80.00,
  '{"canvasJson":"{\\"version\\":\\"6.0.0\\",\\"objects\\":[{\\"type\\":\\"IText\\",\\"text\\":\\"ZOMIEKS\\",\\"fontSize\\":36,\\"fontWeight\\":\\"bold\\",\\"fill\\":\\"#1A1A1A\\",\\"left\\":250,\\"top\\":230,\\"originX\\":\\"center\\",\\"originY\\":\\"center\\"}]}","tshirtColor":"#FFFFFF"}',
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="160" height="226"><text x="50%" y="50%" fill="%231A1A1A" font-size="36" font-weight="bold" font-family="sans-serif" text-anchor="middle" dominant-baseline="middle">ZOMIEKS</text></svg>',
  'White',
  'published',
  '2026-01-10T09:00:00Z',
  '2026-01-10T09:00:00Z'
);

-- 2. Minimal Black Chest Tee
INSERT OR IGNORE INTO products (
  id, seller_id, name, base_price, markup,
  design_text, design_image_url, tshirt_color, status, created_at, updated_at
) VALUES (
  'prod-seed-black-01',
  'seed-seller-001',
  'Minimal Black Chest Tee',
  120.00, 90.00,
  '{"canvasJson":"{\\"version\\":\\"6.0.0\\",\\"objects\\":[{\\"type\\":\\"IText\\",\\"text\\":\\"ZOMIEKS\\",\\"fontSize\\":36,\\"fontWeight\\":\\"bold\\",\\"fill\\":\\"#FFFFFF\\",\\"left\\":250,\\"top\\":230,\\"originX\\":\\"center\\",\\"originY\\":\\"center\\"}]}","tshirtColor":"#1A1A1A"}',
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="160" height="226"><text x="50%" y="50%" fill="%23FFFFFF" font-size="36" font-weight="bold" font-family="sans-serif" text-anchor="middle" dominant-baseline="middle">ZOMIEKS</text></svg>',
  'Black',
  'published',
  '2026-01-11T10:00:00Z',
  '2026-01-11T10:00:00Z'
);

-- 3. White Statement Tee
INSERT OR IGNORE INTO products (
  id, seller_id, name, base_price, markup,
  design_text, design_image_url, tshirt_color, status, created_at, updated_at
) VALUES (
  'prod-seed-white-02',
  'seed-seller-001',
  'White Statement Tee',
  120.00, 100.00,
  '{"canvasJson":"{\"version\":\"6.0.0\",\"objects\":[{\"type\":\"IText\",\"text\":\"MADE IN SA\",\"fontSize\":28,\"fontWeight\":\"bold\",\"fill\":\"#333333\",\"left\":250,\"top\":210,\"originX\":\"center\",\"originY\":\"center\"},{\"type\":\"IText\",\"text\":\"by Zomieks\",\"fontSize\":16,\"fontWeight\":\"normal\",\"fill\":\"#666666\",\"left\":250,\"top\":258,\"originX\":\"center\",\"originY\":\"center\"}]}","tshirtColor":"#FFFFFF"}',
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="160" height="226"><text x="50%25" y="40%25" fill="%23333333" font-size="28" font-weight="bold" font-family="sans-serif" text-anchor="middle" dominant-baseline="middle">MADE IN SA</text><text x="50%25" y="60%25" fill="%23666666" font-size="16" font-family="sans-serif" text-anchor="middle" dominant-baseline="middle">by Zomieks</text></svg>',
  'White',
  'published',
  '2026-01-15T11:00:00Z',
  '2026-01-15T11:00:00Z'
);

-- 4. Black Oversized Drop Tee
INSERT OR IGNORE INTO products (
  id, seller_id, name, base_price, markup,
  design_text, design_image_url, tshirt_color, status, created_at, updated_at
) VALUES (
  'prod-seed-black-02',
  'seed-seller-001',
  'Black Oversized Drop Tee',
  130.00, 95.00,
  '{"canvasJson":"{\"version\":\"6.0.0\",\"objects\":[{\"type\":\"IText\",\"text\":\"THE COLLECTIVE\",\"fontSize\":24,\"fontWeight\":\"bold\",\"fill\":\"#FFFFFF\",\"left\":250,\"top\":200,\"originX\":\"center\",\"originY\":\"center\"},{\"type\":\"IText\",\"text\":\"EST. 2026\",\"fontSize\":14,\"fontWeight\":\"normal\",\"fill\":\"#BBBBBB\",\"left\":250,\"top\":240,\"originX\":\"center\",\"originY\":\"center\"}]}","tshirtColor":"#1A1A1A"}',
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="160" height="226"><text x="50%25" y="40%25" fill="%23FFFFFF" font-size="24" font-weight="bold" font-family="sans-serif" text-anchor="middle" dominant-baseline="middle">THE COLLECTIVE</text><text x="50%25" y="60%25" fill="%23BBBBBB" font-size="14" font-family="sans-serif" text-anchor="middle" dominant-baseline="middle">EST. 2026</text></svg>',
  'Black',
  'published',
  '2026-01-20T12:00:00Z',
  '2026-01-20T12:00:00Z'
);

-- 5. White Draft — not published (only visible to seller)
INSERT OR IGNORE INTO products (
  id, seller_id, name, base_price, markup,
  design_text, design_image_url, tshirt_color, status, created_at, updated_at
) VALUES (
  'prod-seed-white-draft',
  'seed-seller-001',
  'Untitled White Design',
  120.00, 60.00,
  '{"canvasJson":"{\"version\":\"6.0.0\",\"objects\":[]}","tshirtColor":"#FFFFFF"}',
  NULL,
  'White',
  'draft',
  '2026-02-01T08:00:00Z',
  '2026-02-01T08:00:00Z'
);

-- ---------------------------------------------------------------
-- Sample orders for demo seller
-- ---------------------------------------------------------------

INSERT OR IGNORE INTO orders (
  id, order_ref, product_id, seller_id, buyer_email, quantity,
  unit_price, subtotal, platform_fee, seller_amount,
  currency, status, fulfillment_status, created_at, updated_at
) VALUES (
  'order-seed-001',
  'ZPD-000001',
  'prod-seed-white-01',
  'seed-seller-001',
  'customer1@example.com',
  1, 200.00, 200.00, 30.00, 170.00,
  'ZAR', 'paid', 'fulfilled',
  '2026-02-05T09:30:00Z', '2026-02-05T09:30:00Z'
),
(
  'order-seed-002',
  'ZPD-000002',
  'prod-seed-black-01',
  'seed-seller-001',
  'customer2@example.com',
  2, 210.00, 420.00, 63.00, 357.00,
  'ZAR', 'paid', 'in_production',
  '2026-02-10T14:00:00Z', '2026-02-10T14:00:00Z'
),
(
  'order-seed-003',
  'ZPD-000003',
  'prod-seed-white-02',
  'seed-seller-001',
  'customer3@example.com',
  1, 220.00, 220.00, 33.00, 187.00,
  'ZAR', 'paid', 'shipped',
  '2026-02-18T10:15:00Z', '2026-02-18T10:15:00Z'
),
(
  'order-seed-004',
  'ZPD-000004',
  'prod-seed-black-02',
  'seed-seller-001',
  'customer4@example.com',
  1, 225.00, 225.00, 33.75, 191.25,
  'ZAR', 'pending_payment', 'awaiting_payment',
  '2026-02-28T16:45:00Z', '2026-02-28T16:45:00Z'
);

-- ---------------------------------------------------------------
-- Platform settings (idempotent)
-- ---------------------------------------------------------------
INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('hold_period_days', '7');
INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('platform_fee_percent', '15');
INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('withdrawal_min_zar', '100');
INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('supported_colors', 'White,Black');
INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('supported_garments', 'Unisex Crew Neck Tee');
