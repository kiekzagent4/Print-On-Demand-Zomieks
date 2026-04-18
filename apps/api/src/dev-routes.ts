import { Hono, type Context } from "hono";
import { requireDatabase } from "./db";
import { hashPassword } from "./security";
import { getUserContext, requireRole } from "./auth";

type Env = {
  PLATFORM_FEE_PERCENT: string;
  DEFAULT_CURRENCY: string;
  WITHDRAWAL_MIN_ZAR?: string;
  OZOW_CALLBACK_SECRET?: string;
  OZOW_SITE_CODE?: string;
  OZOW_PRIVATE_KEY?: string;
  OZOW_API_KEY?: string;
  OZOW_IS_TEST?: string;
  API_BASE_URL?: string;
  SITE_BASE_URL?: string;
  JWT_SECRET?: string;
  RESEND_API_KEY?: string;
  ENABLE_DEV_HTTP_ROUTES?: string;
  TURNSTILE_SECRET_KEY?: string;
  DB?: D1Database;
  ASSETS?: R2Bucket;
  CONFIG_CACHE?: KVNamespace;
};

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

function ensureDevHttpRoutesEnabled(context: { env: Env }) {
  // Double-guard: block dev routes if SITE_BASE_URL looks like production
  const siteUrl = String((context.env as unknown as Record<string, unknown>).SITE_BASE_URL || "");
  if (siteUrl.includes("zomieks.com")) {
    console.error("[dev-routes] BLOCKED: dev routes cannot run in production");
    return new Response("Not Found", { status: 404 });
  }
  if (context.env.ENABLE_DEV_HTTP_ROUTES === "true") {
    return null;
  }
  return new Response("Not Found", { status: 404 });
}

function ensureAdminForDev(context: Context<{ Bindings: Env; Variables: Variables }>) {
  const roleErr = requireRole(context, ["admin"]);
  if (roleErr) return roleErr;
  return ensureDevHttpRoutesEnabled(context);
}

export const devRoutesRouter = new Hono<{ Bindings: Env; Variables: Variables }>();

// DEV-ONLY: Apply missing ALTER TABLE migrations via HTTP
devRoutesRouter.post("/dev/migrate", async (context) => {
  const disabled = ensureAdminForDev(context);
  if (disabled) return disabled;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "No DB" }, 503);

  const alterStatements = [
    "ALTER TABLE seller_assets ADD COLUMN data_base64 TEXT",
    "ALTER TABLE products ADD COLUMN sellable_colors TEXT DEFAULT '[\"#FFFFFF\",\"#1A1A1A\"]'",
    "ALTER TABLE products ADD COLUMN preview_color TEXT DEFAULT '#1A1A1A'",
    "ALTER TABLE orders ADD COLUMN tshirt_color TEXT DEFAULT '#FFFFFF'",
    "ALTER TABLE orders ADD COLUMN buyer_name TEXT DEFAULT NULL",
    "ALTER TABLE orders ADD COLUMN buyer_phone TEXT DEFAULT NULL",
    "ALTER TABLE orders ADD COLUMN shipping_address TEXT DEFAULT NULL",
    "ALTER TABLE products ADD COLUMN design_json TEXT DEFAULT NULL",
    "ALTER TABLE sellers ADD COLUMN reset_token TEXT DEFAULT NULL",
    "ALTER TABLE sellers ADD COLUMN reset_token_expires DATETIME DEFAULT NULL",
    "ALTER TABLE sellers ADD COLUMN is_email_verified BOOLEAN DEFAULT FALSE",
    "ALTER TABLE sellers ADD COLUMN email_verification_token TEXT DEFAULT NULL",
    "ALTER TABLE sellers ADD COLUMN kyc_status TEXT DEFAULT 'pending'",
    "ALTER TABLE sellers ADD COLUMN bank_details TEXT",
    "ALTER TABLE admin_users ADD COLUMN passphrase_hash TEXT",
    "ALTER TABLE admin_users ADD COLUMN name TEXT DEFAULT 'Admin'",
    "ALTER TABLE sellers ADD COLUMN paid_theme_config TEXT DEFAULT '{}'",
  ];

  const createStatements = [
    `CREATE TABLE IF NOT EXISTS sys_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
    `INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('smtp_host', 'smtp.secureserver.net')`,
    `INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('smtp_port', '465')`,
    `INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('smtp_user', 'info@zomieks.com')`,
    `INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('smtp_pass', '')`,
    `INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('ozow_site_code', '')`,
    `INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('ozow_private_key', '')`,
    `INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('ozow_api_key', '')`,
    `INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('ozow_is_test', 'true')`,
    `CREATE TABLE IF NOT EXISTS product_templates (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS product_views (id TEXT PRIMARY KEY, template_id TEXT NOT NULL REFERENCES product_templates(id) ON DELETE CASCADE, view_name TEXT NOT NULL, mockup_url TEXT NOT NULL, safezone_json TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS fabric_palettes (id TEXT PRIMARY KEY, template_id TEXT NOT NULL REFERENCES product_templates(id) ON DELETE CASCADE, color_name TEXT NOT NULL, hex_code TEXT, texture_url TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS theme_catalog (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', is_free INTEGER NOT NULL DEFAULT 1, price_zar REAL NOT NULL DEFAULT 0, preview_gradient TEXT NOT NULL DEFAULT '', features_json TEXT DEFAULT '[]', sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS seller_theme_purchases (id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), seller_id TEXT NOT NULL, theme_id TEXT NOT NULL, amount_zar REAL NOT NULL, payment_provider TEXT DEFAULT 'ozow', payment_ref TEXT, status TEXT NOT NULL DEFAULT 'pending', purchased_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE, UNIQUE(seller_id, theme_id))`,
    `CREATE INDEX IF NOT EXISTS idx_stp_seller ON seller_theme_purchases(seller_id)`,
    `CREATE INDEX IF NOT EXISTS idx_stp_theme ON seller_theme_purchases(theme_id)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('starter', 'Starter', 'Clean and simple', 1, 0, 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', '[]', 1)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('bold', 'Bold', 'High contrast layout', 1, 0, 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)', '[]', 2)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('minimal', 'Minimal', 'Elegant whitespace design', 1, 0, 'linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)', '[]', 3)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('vibrant', 'Vibrant', 'Energetic streetwear vibe', 1, 0, 'linear-gradient(135deg, #ffecd2 0%, #fcb69f 100%)', '[]', 4)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('luxury', 'Luxury', 'Premium dark with gold', 1, 0, 'linear-gradient(135deg, #1a1a2e 0%, #c9a84c 100%)', '[]', 5)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('retro', 'Retro', 'Vintage warm palette', 1, 0, 'linear-gradient(135deg, #f4845f 0%, #f25c54 100%)', '[]', 6)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('neon', 'Neon', 'Dark mode neon glow', 1, 0, 'linear-gradient(135deg, #0d0d0d 0%, #ff00ff 100%)', '[]', 7)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('earthy', 'Earthy', 'Natural organic feel', 1, 0, 'linear-gradient(135deg, #606c38 0%, #dda15e 100%)', '[]', 8)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('pastel', 'Pastel', 'Soft dreamy aesthetic', 1, 0, 'linear-gradient(135deg, #fbc2eb 0%, #a6c1ee 100%)', '[]', 9)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('tech', 'Tech', 'Clean tech startup look', 1, 0, 'linear-gradient(135deg, #0f172a 0%, #1e40af 100%)', '[]', 10)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('flash-drop', 'Flash Drop', 'Urgency-driven with countdown timer', 0, 249, 'linear-gradient(135deg, #dc2626 0%, #f59e0b 100%)', '["countdown","urgency-badges"]', 11)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('parallax-pro', 'Parallax Pro', 'Depth and motion with parallax', 0, 199, 'linear-gradient(135deg, #e0f2fe 0%, #0284c7 100%)', '["parallax","scroll-animations"]', 12)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('social-proof', 'Social Proof', 'Trust-building purchase notifications', 0, 249, 'linear-gradient(135deg, #10b981 0%, #6ee7b7 100%)', '["social-toast","trust-badges"]', 13)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('spotlight', 'Spotlight', 'Cinematic featured product hero', 0, 349, 'linear-gradient(135deg, #0f172a 0%, #f59e0b 100%)', '["featured-product","hover-zoom"]', 14)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('glassmorphic', 'Glassmorphic', 'Frosted glass with animated gradients', 0, 299, 'linear-gradient(135deg, #a855f7 0%, #6366f1 100%)', '["glass-cards","animated-bg"]', 15)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('convert-pro', 'Convert Pro', 'Maximum conversion with urgency', 0, 499, 'linear-gradient(135deg, #f97316 0%, #1e293b 100%)', '["conversion-bar","countdown","quick-add"]', 16)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('editorial', 'Editorial', 'Magazine-style elegant typography', 0, 299, 'linear-gradient(135deg, #faf5ff 0%, #7c3aed 100%)', '["magazine-layout","drop-caps"]', 17)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('streetwear', 'Streetwear', 'Urban drops with marquee ticker', 0, 249, 'linear-gradient(135deg, #18181b 0%, #22d3ee 100%)', '["marquee","hover-invert","drop-badges"]', 18)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('seasonal', 'Seasonal', 'Animated particles and decorations', 0, 349, 'linear-gradient(135deg, #065f46 0%, #fbbf24 100%)', '["particles","seasonal-badge"]', 19)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('aurora', 'Aurora Borealis', 'Ethereal northern lights gradients', 0, 249, 'linear-gradient(135deg, #06b6d4 0%, #a855f7 100%)', '["animated-bg","scroll-animations"]', 20)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('tokyo-night', 'Tokyo Night', 'Cyberpunk neon glow effects', 0, 349, 'linear-gradient(135deg, #0d0d1a 0%, #00e5ff 100%)', '["marquee","animated-bg","scroll-animations"]', 21)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('art-deco', 'Art Deco', '1920s geometric elegance', 0, 299, 'linear-gradient(135deg, #0a0a14 0%, #d4a843 100%)', '["scroll-animations","hover-zoom"]', 22)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('dark-mode-pro', 'Dark Mode Pro', 'OLED-black with accent glow', 0, 299, 'linear-gradient(135deg, #000000 0%, #00ff88 100%)', '["glass-cards","scroll-animations","hover-zoom"]', 23)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('magazine', 'Magazine', 'Editorial featured hero spreads', 0, 349, 'linear-gradient(135deg, #faf7f2 0%, #c41e3a 100%)', '["featured-product","magazine-layout","drop-caps"]', 24)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('zen', 'Zen', 'Minimalist Japanese whitespace', 0, 199, 'linear-gradient(135deg, #faf8f5 0%, #2d5016 100%)', '["scroll-animations","particles"]', 25)`,
    `CREATE TABLE IF NOT EXISTS webhook_processed (idempotency_key TEXT PRIMARY KEY, endpoint TEXT NOT NULL, status_code INTEGER NOT NULL DEFAULT 200, processed_at TEXT NOT NULL DEFAULT (datetime('now')), payload_json TEXT)`,
    `CREATE INDEX IF NOT EXISTS idx_webhook_processed_endpoint ON webhook_processed(endpoint)`,
    "ALTER TABLE orders ADD COLUMN tshirt_size TEXT DEFAULT 'M'",
  ];

  const results: string[] = [];
  for (const sql of alterStatements) {
    try {
      await database.prepare(sql).run();
      results.push("OK: " + sql.substring(0, 60));
    } catch (e: unknown) {
      const msg = (e as Error).message;
      if (msg.includes("duplicate column")) {
        results.push("SKIP (exists): " + sql.substring(0, 60));
      } else {
        results.push("ERR: " + msg);
      }
    }
  }
  for (const sql of createStatements) {
    try {
      await database.prepare(sql).run();
      results.push("OK: " + sql.substring(0, 60));
    } catch (e: unknown) {
      results.push("ERR: " + (e as Error).message);
    }
  }
  return context.json({ migrated: true, results });
});

// DEV-ONLY: Apply seed data via HTTP (remove in production)
devRoutesRouter.post("/dev/seed", async (context) => {
  const disabled = ensureAdminForDev(context);
  if (disabled) return disabled;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "No DB" }, 503);

  const seedStatements = [
    `INSERT OR IGNORE INTO sellers (id, email, role, store_slug, name, created_at) VALUES ('seed-seller-001', 'demo@zomieks.com', 'seller', 'demo-store', 'Demo Store', '2026-01-01T08:00:00Z')`,
    `UPDATE sellers SET primary_color = '#7b2cbf', secondary_color = '#5a189a', font_family = 'Inter', template_id = 'starter', gradient_enabled = 1, hero_subtitle = 'Premium Black & White tees, made to order in South Africa.', hero_cta_text = 'Shop Now', products_title = 'Our Collection' WHERE id = 'seed-seller-001'`,
    // Money columns are stored as integer cents — every literal below is the
    // cent value (rand × 100). A seller balance of R1250.00 is 125000 cents.
    `INSERT OR IGNORE INTO seller_balances (seller_id, available_amount, pending_amount) VALUES ('seed-seller-001', 125000, 35000)`,
    `INSERT OR IGNORE INTO kyc_profiles (seller_id, status) VALUES ('seed-seller-001', 'verified')`,
    `INSERT OR IGNORE INTO storefront_settings (seller_id, menu_json, banner_json, products_json, footer_json, template_id, primary_color, secondary_color, font_family) VALUES ('seed-seller-001', '{"title":"The Monochrome Collective","links":["Home","Products","Track Order"]}', '{"heading":"Bold prints. Two colours. Endless style.","imageUrl":null}', '{"layout":"grid","showReviews":false}', '{"trackOrderEnabled":true,"socialLinks":[],"layoutBgColor":"#111827","layoutTextColor":"#ffffff"}', 'starter', '#7b2cbf', '#5a189a', 'Inter')`,
    `INSERT OR IGNORE INTO products (id, seller_id, name, base_price, markup, design_text, design_image_url, tshirt_color, status, created_at, updated_at) VALUES ('prod-seed-white-01', 'seed-seller-001', 'Classic White Logo Tee', 12000, 8000, '{"canvasJson":"{}","tshirtColor":"#FFFFFF"}', NULL, 'White', 'published', '2026-01-10T09:00:00Z', '2026-01-10T09:00:00Z')`,
    `INSERT OR IGNORE INTO products (id, seller_id, name, base_price, markup, design_text, design_image_url, tshirt_color, status, created_at, updated_at) VALUES ('prod-seed-black-01', 'seed-seller-001', 'Minimal Black Chest Tee', 12000, 9000, '{"canvasJson":"{}","tshirtColor":"#1A1A1A"}', NULL, 'Black', 'published', '2026-01-11T10:00:00Z', '2026-01-11T10:00:00Z')`,
    `INSERT OR IGNORE INTO products (id, seller_id, name, base_price, markup, design_text, design_image_url, tshirt_color, status, created_at, updated_at) VALUES ('prod-seed-white-02', 'seed-seller-001', 'White Statement Tee', 12000, 10000, '{"canvasJson":"{}","tshirtColor":"#FFFFFF"}', NULL, 'White', 'published', '2026-01-15T11:00:00Z', '2026-01-15T11:00:00Z')`,
    `INSERT OR IGNORE INTO products (id, seller_id, name, base_price, markup, design_text, design_image_url, tshirt_color, status, created_at, updated_at) VALUES ('prod-seed-black-02', 'seed-seller-001', 'Black Oversized Drop Tee', 13000, 9500, '{"canvasJson":"{}","tshirtColor":"#1A1A1A"}', NULL, 'Black', 'published', '2026-01-20T12:00:00Z', '2026-01-20T12:00:00Z')`,
    `INSERT OR IGNORE INTO products (id, seller_id, name, base_price, markup, design_text, design_image_url, tshirt_color, status, created_at, updated_at) VALUES ('prod-seed-white-draft', 'seed-seller-001', 'Untitled White Design', 12000, 6000, '{"canvasJson":"{}","tshirtColor":"#FFFFFF"}', NULL, 'White', 'draft', '2026-02-01T08:00:00Z', '2026-02-01T08:00:00Z')`,
    `INSERT OR IGNORE INTO orders (id, order_ref, product_id, seller_id, buyer_email, quantity, unit_price, subtotal, platform_fee, seller_amount, currency, status, fulfillment_status, created_at, updated_at) VALUES ('order-seed-001', 'ZPD-000001', 'prod-seed-white-01', 'seed-seller-001', 'customer1@example.com', 1, 20000, 20000, 3000, 17000, 'ZAR', 'paid', 'fulfilled', '2026-02-05T09:30:00Z', '2026-02-05T09:30:00Z')`,
    `INSERT OR IGNORE INTO orders (id, order_ref, product_id, seller_id, buyer_email, quantity, unit_price, subtotal, platform_fee, seller_amount, currency, status, fulfillment_status, created_at, updated_at) VALUES ('order-seed-002', 'ZPD-000002', 'prod-seed-black-01', 'seed-seller-001', 'customer2@example.com', 2, 21000, 42000, 6300, 35700, 'ZAR', 'paid', 'in_production', '2026-02-10T14:00:00Z', '2026-02-10T14:00:00Z')`,
    `INSERT OR IGNORE INTO orders (id, order_ref, product_id, seller_id, buyer_email, quantity, unit_price, subtotal, platform_fee, seller_amount, currency, status, fulfillment_status, created_at, updated_at) VALUES ('order-seed-003', 'ZPD-000003', 'prod-seed-white-02', 'seed-seller-001', 'customer3@example.com', 1, 22000, 22000, 3300, 18700, 'ZAR', 'paid', 'shipped', '2026-02-18T10:15:00Z', '2026-02-18T10:15:00Z')`,
    `INSERT OR IGNORE INTO orders (id, order_ref, product_id, seller_id, buyer_email, quantity, unit_price, subtotal, platform_fee, seller_amount, currency, status, fulfillment_status, created_at, updated_at) VALUES ('order-seed-004', 'ZPD-000004', 'prod-seed-black-02', 'seed-seller-001', 'customer4@example.com', 1, 22500, 22500, 3375, 19125, 'ZAR', 'pending_payment', 'awaiting_payment', '2026-02-28T16:45:00Z', '2026-02-28T16:45:00Z')`,
    `INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('hold_period_days', '14')`,
    `INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('platform_fee_percent', '15')`,
    `INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('withdrawal_min_zar', '100')`,
    `INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('supported_colors', 'White,Black')`,
    `INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('supported_garments', 'Unisex Crew Neck Tee')`,
    `INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('shipping_flat_zar', '100')`,
    `INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('vat_rate_percent', '15')`,
    `INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('base_price_zar', '231')`,

  ];

  const results: string[] = [];
  for (const sql of seedStatements) {
    try {
      await database.prepare(sql).run();
      results.push("OK");
    } catch (e: unknown) {
      results.push(`ERR: ${(e as Error).message}`);
    }
  }

  // Hash password for demo seller — use env var or generate random password
  try {
    const devSellerPw = (context.env as unknown as Record<string, string>).DEV_SELLER_PASSWORD || crypto.randomUUID().slice(0, 16);
    const pw = await hashPassword(devSellerPw);
    await database.prepare("UPDATE sellers SET password_hash = ?1 WHERE id = ?2").bind(pw, "seed-seller-001").run();
    results.push(`Seller password set (${(context.env as unknown as Record<string, string>).DEV_SELLER_PASSWORD ? "from env" : "random: " + devSellerPw})`);
  } catch (e: unknown) {
    results.push(`Password hash ERR: ${(e as Error).message}`);
  }

  // Create admin user — use env var or generate random password
  try {
    const adminPw = (context.env as unknown as Record<string, string>).ADMIN_INIT_PASSPHRASE || crypto.randomUUID().slice(0, 16);
    const adminEmail = (context.env as unknown as Record<string, string>).ADMIN_INIT_EMAIL || "admin@zomieks.com";
    const hashedPw = await hashPassword(adminPw);
    await database.prepare(`INSERT OR IGNORE INTO admin_users (id, email, passphrase, passphrase_hash, created_at) VALUES ('admin-001', ?1, '', ?2, '2026-01-01T00:00:00Z')`).bind(adminEmail, hashedPw).run();
    results.push(`Admin user set (${(context.env as unknown as Record<string, string>).ADMIN_INIT_PASSPHRASE ? "from env" : "random: " + adminPw})`);
  } catch (e: unknown) {
    results.push(`Admin user ERR: ${(e as Error).message}`);
  }

  // Create test printing partner
  try {
    const partnerPw = (context.env as unknown as Record<string, string>).DEV_PARTNER_PASSWORD || "TestPartner123!";
    const partnerHash = await hashPassword(partnerPw);
    await database.prepare(
      `INSERT OR IGNORE INTO printing_partners (id, name, email, password_hash, phone, company_name, is_active, created_at, updated_at)
       VALUES ('partner-test-001', 'ZomPrint Demo', 'partner@zomieks.com', ?1, '+27123456789', 'ZomPrint Demo (Pty) Ltd', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`
    ).bind(partnerHash).run();
    results.push(`Partner account created (email: partner@zomieks.com, password: ${partnerPw})`);
  } catch (e: unknown) {
    results.push(`Partner ERR: ${(e as Error).message}`);
  }

  return context.json({ seeded: true, results });
});

// DEV-ONLY: Seed realistic sales data (orders + Design Hub + withdrawals)
devRoutesRouter.post("/dev/seed-sales", async (context) => {
  // Dev-only: skip admin auth for seeding, just check dev routes enabled
  const disabled = ensureDevHttpRoutesEnabled(context);
  if (disabled) return disabled;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const results: string[] = [];
  const now = new Date().toISOString();

  try {
    // Ensure seller exists
    const seller = await database.prepare("SELECT id FROM sellers LIMIT 1").first<{id: string}>();
    const sellerId = seller?.id || "seed-seller-001";

    // Ensure product exists. products.base_price + .markup are integer cents.
    const product = await database.prepare("SELECT id, base_price, markup FROM products WHERE status = 'published' LIMIT 1").first<{id: string; base_price: number; markup: number}>();
    let productId = product?.id;
    const basePrice = product?.base_price ?? 23100; // R231.00 in cents
    const markup = product?.markup ?? 6900;         // R69.00 in cents

    if (!productId) {
      productId = crypto.randomUUID();
      await database.prepare(
        `INSERT INTO products (id, seller_id, name, base_price, markup, design_text, status, tshirt_color)
         VALUES (?1, ?2, 'Street Art Tee', ?3, ?4, '{}', 'published', 'White')`
      ).bind(productId, sellerId, basePrice, markup).run();
      results.push("Created product: Street Art Tee");
    }

    // Ensure seller balance exists
    await database.prepare(
      `INSERT OR IGNORE INTO seller_balances (seller_id, available_amount, pending_amount)
       VALUES (?1, 0, 0)`
    ).bind(sellerId).run();

    // Create 5 orders with different statuses
    const orderData = [
      { ref: `ZOM-SALE${Date.now().toString(36).toUpperCase().slice(-4)}A`, status: "paid", fulfillment: "processing", color: "#FFFFFF", size: "M", qty: 1, daysAgo: 0 },
      { ref: `ZOM-SALE${Date.now().toString(36).toUpperCase().slice(-4)}B`, status: "paid", fulfillment: "processing", color: "#1A1A1A", size: "L", qty: 2, daysAgo: 1 },
      { ref: `ZOM-SALE${Date.now().toString(36).toUpperCase().slice(-4)}C`, status: "shipped", fulfillment: "shipped", color: "#2563EB", size: "XL", qty: 1, daysAgo: 3 },
      { ref: `ZOM-SALE${Date.now().toString(36).toUpperCase().slice(-4)}D`, status: "delivered", fulfillment: "delivered", color: "#DC2626", size: "S", qty: 3, daysAgo: 7 },
      { ref: `ZOM-SALE${Date.now().toString(36).toUpperCase().slice(-4)}E`, status: "completed", fulfillment: "delivered", color: "#FFFFFF", size: "M", qty: 1, daysAgo: 14 },
    ];

    for (const od of orderData) {
      const orderId = crypto.randomUUID();
      // All money is cents. basePrice/markup already cents from products.
      const unitPrice = basePrice + markup;
      const subtotal = unitPrice * od.qty;
      const platformFee = Math.round(markup * od.qty * 0.15);
      const sellerAmount = markup * od.qty - platformFee;
      const shippingAmount = 10000;   // R100.00 in cents
      const actualShipping = 6500;    // R65.00 in cents
      const shippingMarkup = 3500;    // R35.00 in cents
      const vatAmount = Math.round((subtotal + shippingAmount) * 15 / 115);
      const d = new Date();
      d.setDate(d.getDate() - od.daysAgo);

      await database.prepare(
        `INSERT INTO orders (id, order_ref, product_id, seller_id, buyer_email, buyer_name, buyer_phone, shipping_address, quantity, unit_price, subtotal, platform_fee, seller_amount, currency, tshirt_color, tshirt_size, shipping_amount, actual_shipping_cost, shipping_markup, vat_amount, status, fulfillment_status, tracking_number, courier, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, 'ZAR', ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25)`
      ).bind(
        orderId, od.ref, productId, sellerId,
        `buyer${od.daysAgo}@test.com`, `Test Buyer ${od.daysAgo}`, "+2712345678" + od.daysAgo,
        `${123 + od.daysAgo} Test Street, Cape Town, 8001`,
        od.qty, unitPrice, subtotal, platformFee, sellerAmount,
        od.color, od.size, shippingAmount, actualShipping, shippingMarkup,
        vatAmount,
        od.status, od.fulfillment,
        od.status === "shipped" || od.status === "delivered" ? `TCG${Date.now().toString(36).toUpperCase().slice(-6)}` : null,
        od.status === "shipped" || od.status === "delivered" ? "The Courier Guy" : null,
        d.toISOString(), now,
      ).run();

      // Update seller balance for completed/delivered orders. Balances are
      // integer cents — no ROUND()/100 wrapping needed.
      if (od.status === "delivered" || od.status === "completed") {
        await database.prepare(
          "UPDATE seller_balances SET available_amount = available_amount + ?1, updated_at = ?2 WHERE seller_id = ?3"
        ).bind(sellerAmount, now, sellerId).run();
      } else if (od.status === "paid" || od.status === "shipped") {
        await database.prepare(
          "UPDATE seller_balances SET pending_amount = pending_amount + ?1, updated_at = ?2 WHERE seller_id = ?3"
        ).bind(sellerAmount, now, sellerId).run();
      }

      results.push(`Order ${od.ref}: ${od.status} (R${subtotal.toFixed(2)} × ${od.qty})`);
    }

    // Create Design Hub listing + purchases
    const designId = crypto.randomUUID();
    await database.prepare(
      `INSERT OR IGNORE INTO design_marketplace (id, seller_id, name, description, category, design_data, price, status, sales_count, view_count, total_revenue, tags)
       VALUES (?1, ?2, 'Retro Wave Sunset', 'A vibrant retro-inspired sunset design', 'retro', '{}', 7500, 'active', 3, 47, 22500, 'bestseller,featured')`
    ).bind(designId, sellerId).run();
    results.push("Design Hub listing: Retro Wave Sunset (R75.00)");

    // Create a 2nd seller to be the buyer of Design Hub items
    try {
      const buyer2Id = crypto.randomUUID();
      await database.prepare(
        `INSERT OR IGNORE INTO sellers (id, email, name, store_slug, role) VALUES (?1, 'buyer2@test.com', 'DesignBuyer', 'design-buyer', 'seller')`
      ).bind(buyer2Id).run();
      await database.prepare(
        `INSERT OR IGNORE INTO seller_balances (seller_id, available_amount, pending_amount) VALUES (?1, 0, 0)`
      ).bind(buyer2Id).run();

      // Get buyer2 actual ID (might already exist)
      const actualBuyer2 = await database.prepare("SELECT id FROM sellers WHERE email = 'buyer2@test.com'").first<{id: string}>();
      const b2Id = actualBuyer2?.id || buyer2Id;

      // Create 3 Design Hub purchases
      for (let i = 0; i < 3; i++) {
        const purchId = crypto.randomUUID();
        const pricePaid = 7500;
        const platformFee = 1125;
        const sellerEarned = 6375;
        const d = new Date();
        d.setDate(d.getDate() - i * 2);
        await database.prepare(
          `INSERT INTO design_marketplace_purchases (id, buyer_id, template_id, product_id, price_paid, seller_earned, platform_fee, created_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`
        ).bind(purchId, b2Id, designId, productId!, pricePaid, sellerEarned, platformFee, d.toISOString()).run();
      }
      results.push("3 Design Hub purchases created (R75 each)");
    } catch (e: unknown) {
      results.push(`Design Hub purchases: ${(e as Error).message}`);
    }

    // Create a refund request for one of the orders
    const refundOrderRef = orderData[1].ref;
    try {
      // Try with buyer_phone first, fall back without it
      await database.prepare(
        `INSERT INTO refund_requests (id, order_ref, buyer_email, buyer_name, buyer_phone, reason, bank_name, account_holder, account_number, branch_code, status, created_at)
         VALUES (?1, ?2, 'buyer1@test.com', 'Test Buyer 1', '0721234567', 'The print is misaligned and the colors are faded. The design is not centered on the shirt.', 'Capitec', 'Test Buyer 1', '1234567890', '470010', 'pending', ?3)`
      ).bind(crypto.randomUUID(), refundOrderRef, now).run();
    } catch {
      // buyer_phone column might not exist yet
      await database.prepare(
        `INSERT INTO refund_requests (id, order_ref, buyer_email, buyer_name, reason, bank_name, account_holder, account_number, branch_code, status, created_at)
         VALUES (?1, ?2, 'buyer1@test.com', 'Test Buyer 1', 'The print is misaligned and the colors are faded. The design is not centered on the shirt.', 'Capitec', 'Test Buyer 1', '1234567890', '470010', 'pending', ?3)`
      ).bind(crypto.randomUUID(), refundOrderRef, now).run();
    }
    results.push(`Refund request created for ${refundOrderRef}`);

    // Create a withdrawal request
    await database.prepare(
      `INSERT OR IGNORE INTO withdrawal_requests (id, seller_id, amount, bank_account_masked, status, created_at)
       VALUES (?1, ?2, 250.00, '****7890', 'requested', ?3)`
    ).bind(crypto.randomUUID(), sellerId, now).run();
    results.push("Withdrawal request created (R250.00)");

    results.push("--- All seed sales data created successfully ---");
  } catch (e: unknown) {
    results.push(`ERROR: ${(e as Error).message}`);
  }

  return context.json({ seeded: true, results });
});
