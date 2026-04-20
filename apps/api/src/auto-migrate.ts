/**
 * Auto-migration for local development.
 * Runs CREATE TABLE IF NOT EXISTS + ALTER TABLE (idempotent) + default seed inserts
 * so the API self-heals when wrangler creates a fresh D1 database.
 */

import { hashPassword, verifyPassword } from "./security";

const WELL_KNOWN_DEFAULT_ADMIN_PASSPHRASE = "zomieks-admin-2026";

const createStatements: string[] = [
  // 0001
  `CREATE TABLE IF NOT EXISTS sellers (id TEXT PRIMARY KEY, email TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'seller', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, seller_id TEXT NOT NULL, name TEXT NOT NULL, base_price REAL NOT NULL, markup REAL NOT NULL, design_text TEXT NOT NULL, design_image_url TEXT, status TEXT NOT NULL DEFAULT 'draft', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE)`,
  // 0002
  `CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, order_ref TEXT NOT NULL UNIQUE, product_id TEXT NOT NULL, seller_id TEXT NOT NULL, buyer_email TEXT NOT NULL, quantity INTEGER NOT NULL DEFAULT 1, unit_price REAL NOT NULL, subtotal REAL NOT NULL, platform_fee REAL NOT NULL, seller_amount REAL NOT NULL, currency TEXT NOT NULL DEFAULT 'ZAR', status TEXT NOT NULL DEFAULT 'pending_payment', fulfillment_status TEXT NOT NULL DEFAULT 'awaiting_payment', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (product_id) REFERENCES products(id), FOREIGN KEY (seller_id) REFERENCES sellers(id))`,
  `CREATE TABLE IF NOT EXISTS payments (id TEXT PRIMARY KEY, order_id TEXT NOT NULL, provider TEXT NOT NULL, provider_reference TEXT NOT NULL, amount REAL NOT NULL, status TEXT NOT NULL DEFAULT 'initiated', payload_json TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS seller_balances (seller_id TEXT PRIMARY KEY, available_amount REAL NOT NULL DEFAULT 0, pending_amount REAL NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS kyc_profiles (seller_id TEXT PRIMARY KEY, status TEXT NOT NULL DEFAULT 'not_started', provider_reference TEXT, reviewed_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS withdrawal_requests (id TEXT PRIMARY KEY, seller_id TEXT NOT NULL, amount REAL NOT NULL, bank_account_masked TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'requested', notes TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE)`,
  // 0003
  `CREATE TABLE IF NOT EXISTS seller_subscriptions (seller_id TEXT PRIMARY KEY, plan_code TEXT NOT NULL DEFAULT 'free', status TEXT NOT NULL DEFAULT 'active', billing_cycle TEXT NOT NULL DEFAULT 'monthly', amount_zar REAL NOT NULL DEFAULT 0, listing_limit INTEGER NOT NULL DEFAULT 1, current_period_end TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS fulfillment_events (id TEXT PRIMARY KEY, order_id TEXT NOT NULL, provider TEXT NOT NULL, provider_reference TEXT, event_type TEXT NOT NULL, payload_json TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE)`,
  // 0004
  `CREATE TABLE IF NOT EXISTS storefront_settings (seller_id TEXT PRIMARY KEY, menu_json TEXT NOT NULL, banner_json TEXT NOT NULL, products_json TEXT NOT NULL, footer_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS seller_coupons (id TEXT PRIMARY KEY, seller_id TEXT NOT NULL, code TEXT NOT NULL UNIQUE, discount_type TEXT NOT NULL DEFAULT 'percent', discount_value REAL NOT NULL, active INTEGER NOT NULL DEFAULT 1, max_uses INTEGER, uses_count INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS referral_codes (id TEXT PRIMARY KEY, seller_id TEXT NOT NULL, code TEXT NOT NULL UNIQUE, active INTEGER NOT NULL DEFAULT 1, conversions_count INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS referral_events (id TEXT PRIMARY KEY, referral_code_id TEXT NOT NULL, order_id TEXT, event_type TEXT NOT NULL, metadata_json TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (referral_code_id) REFERENCES referral_codes(id) ON DELETE CASCADE, FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL)`,
  // 0005
  `CREATE TABLE IF NOT EXISTS product_reviews (id TEXT PRIMARY KEY, product_id TEXT NOT NULL, order_id TEXT, rating INTEGER NOT NULL, comment TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE, FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL)`,
  // 0006
  `CREATE TABLE IF NOT EXISTS seller_assets (id TEXT PRIMARY KEY, seller_id TEXT NOT NULL, r2_key TEXT NOT NULL UNIQUE, file_name TEXT NOT NULL, content_type TEXT NOT NULL, size_bytes INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS storefront_templates (id TEXT PRIMARY KEY, seller_id TEXT NOT NULL, name TEXT NOT NULL, menu_json TEXT NOT NULL, banner_json TEXT NOT NULL, products_json TEXT NOT NULL, footer_json TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE)`,
  // 0007
  `CREATE TABLE IF NOT EXISTS admin_users (id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), email TEXT NOT NULL UNIQUE, passphrase TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS platform_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS page_views (id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), seller_id TEXT, path TEXT NOT NULL, session_id TEXT, referrer TEXT, viewed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS checkout_events (id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), order_id TEXT, seller_id TEXT, event_type TEXT NOT NULL CHECK(event_type IN ('started', 'completed', 'abandoned')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  // 0008
  `CREATE TABLE IF NOT EXISTS platform_policies (id TEXT PRIMARY KEY DEFAULT 'default', privacy_policy TEXT NOT NULL DEFAULT '', terms_conditions TEXT NOT NULL DEFAULT '', refund_policy TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS audit_log (id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), admin_id TEXT NOT NULL, action TEXT NOT NULL, target_type TEXT, target_id TEXT, details TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  // 0009
  `CREATE TABLE IF NOT EXISTS rate_limit_log (key TEXT NOT NULL, ts INTEGER NOT NULL)`,
  // 0012
  `CREATE TABLE IF NOT EXISTS storefront_audit_log (id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), seller_id TEXT NOT NULL, action TEXT NOT NULL, details TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), FOREIGN KEY (seller_id) REFERENCES sellers(id))`,
  // 0016
  `CREATE TABLE IF NOT EXISTS sys_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
  // 0022
  `CREATE TABLE IF NOT EXISTS theme_catalog (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', is_free INTEGER NOT NULL DEFAULT 1, price_zar REAL NOT NULL DEFAULT 0, preview_gradient TEXT NOT NULL DEFAULT '', features_json TEXT DEFAULT '[]', sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS seller_theme_purchases (id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), seller_id TEXT NOT NULL, theme_id TEXT NOT NULL, amount_zar REAL NOT NULL, payment_provider TEXT DEFAULT 'ozow', payment_ref TEXT, status TEXT NOT NULL DEFAULT 'pending', purchased_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE, UNIQUE(seller_id, theme_id))`,
  // 0023
  `CREATE TABLE IF NOT EXISTS referral_commissions (id TEXT PRIMARY KEY, referrer_seller_id TEXT NOT NULL, referred_seller_id TEXT NOT NULL, order_id TEXT NOT NULL, sale_amount REAL NOT NULL, commission_amount REAL NOT NULL, referral_code TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (referrer_seller_id) REFERENCES sellers(id), FOREIGN KEY (referred_seller_id) REFERENCES sellers(id), FOREIGN KEY (order_id) REFERENCES orders(id))`,
  `CREATE TABLE IF NOT EXISTS notifications (id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), seller_id TEXT NOT NULL, type TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', read INTEGER NOT NULL DEFAULT 0, metadata_json TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE)`,
  // 0024
  `CREATE TABLE IF NOT EXISTS webhook_processed (idempotency_key TEXT PRIMARY KEY, endpoint TEXT NOT NULL, status_code INTEGER NOT NULL DEFAULT 200, processed_at TEXT NOT NULL DEFAULT (datetime('now')), payload_json TEXT)`,
  // 0029
  `CREATE TABLE IF NOT EXISTS ledger_entries (id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), seller_id TEXT NOT NULL, type TEXT NOT NULL, amount REAL NOT NULL, balance_after REAL, reference_type TEXT, reference_id TEXT, description TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE)`,
  // Product templates catalog (admin-managed garment types)
  `CREATE TABLE IF NOT EXISTS product_templates (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, base_price_zar REAL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS product_views (id TEXT PRIMARY KEY, template_id TEXT NOT NULL REFERENCES product_templates(id) ON DELETE CASCADE, view_name TEXT NOT NULL, mockup_url TEXT NOT NULL, safezone_json TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS fabric_palettes (id TEXT PRIMARY KEY, template_id TEXT NOT NULL REFERENCES product_templates(id) ON DELETE CASCADE, color_name TEXT NOT NULL, hex_code TEXT, texture_url TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS template_sizes (id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), template_id TEXT NOT NULL REFERENCES product_templates(id) ON DELETE CASCADE, size_code TEXT NOT NULL, display_name TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
  // 0035 - Template mockups (per-view × per-color)
  `CREATE TABLE IF NOT EXISTS template_mockups (id TEXT PRIMARY KEY, template_id TEXT NOT NULL REFERENCES product_templates(id) ON DELETE CASCADE, view_name TEXT NOT NULL, color_id TEXT NOT NULL REFERENCES fabric_palettes(id) ON DELETE CASCADE, mockup_url TEXT NOT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
  // 0030 - Printing Partner Portal
  `CREATE TABLE IF NOT EXISTS printing_partners (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, phone TEXT, company_name TEXT, is_active INTEGER NOT NULL DEFAULT 1, contract_signed_at TEXT, contract_version TEXT, nda_signed_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS partner_product_prices (id TEXT PRIMARY KEY, partner_id TEXT NOT NULL, product_type TEXT NOT NULL DEFAULT 'tshirt', price_zar REAL NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (partner_id) REFERENCES printing_partners(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS partner_orders (id TEXT PRIMARY KEY, order_id TEXT NOT NULL, partner_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'assigned', partner_price REAL NOT NULL DEFAULT 0, assigned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, accepted_at TEXT, completed_at TEXT, notes TEXT, FOREIGN KEY (order_id) REFERENCES orders(id), FOREIGN KEY (partner_id) REFERENCES printing_partners(id))`,
  `CREATE TABLE IF NOT EXISTS partner_payments (id TEXT PRIMARY KEY, partner_id TEXT NOT NULL, amount REAL NOT NULL, status TEXT NOT NULL DEFAULT 'pending', reference TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, paid_at TEXT, FOREIGN KEY (partner_id) REFERENCES printing_partners(id))`,
  // 0031 - AI Credit System (REMOVED — feature retired; tables are dropped
  // by migration 0062_drop_ai_tables. Do NOT recreate them here on fresh
  // installs. Existing rows are deleted by 0062.)
  `CREATE TABLE IF NOT EXISTS seller_template_purchases (id TEXT PRIMARY KEY, seller_id TEXT NOT NULL, template_id TEXT NOT NULL, amount_zar REAL NOT NULL, payment_ref TEXT, status TEXT NOT NULL DEFAULT 'paid', purchased_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (seller_id) REFERENCES sellers(id), FOREIGN KEY (template_id) REFERENCES product_templates(id), UNIQUE(seller_id, template_id))`,
  // 0038 - Design Marketplace
  `CREATE TABLE IF NOT EXISTS design_marketplace (id TEXT PRIMARY KEY, seller_id TEXT NOT NULL, name TEXT NOT NULL, description TEXT DEFAULT '', category TEXT NOT NULL DEFAULT 'general', design_data TEXT NOT NULL, preview_image_url TEXT, preview_image_url_back TEXT, price INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'active', sales_count INTEGER NOT NULL DEFAULT 0, view_count INTEGER NOT NULL DEFAULT 0, total_revenue INTEGER NOT NULL DEFAULT 0, seller_bio TEXT DEFAULT '', tags TEXT DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), FOREIGN KEY (seller_id) REFERENCES sellers(id))`,
  `CREATE TABLE IF NOT EXISTS design_marketplace_purchases (id TEXT PRIMARY KEY, buyer_id TEXT NOT NULL, template_id TEXT NOT NULL, product_id TEXT NOT NULL, price_paid INTEGER NOT NULL DEFAULT 0, seller_earned INTEGER NOT NULL DEFAULT 0, platform_fee INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')), FOREIGN KEY (buyer_id) REFERENCES sellers(id), FOREIGN KEY (template_id) REFERENCES design_marketplace(id), FOREIGN KEY (product_id) REFERENCES products(id))`,
  `CREATE TABLE IF NOT EXISTS refund_requests (id TEXT PRIMARY KEY, order_ref TEXT NOT NULL, buyer_email TEXT NOT NULL, buyer_name TEXT DEFAULT '', buyer_phone TEXT DEFAULT '', reason TEXT NOT NULL, bank_name TEXT DEFAULT '', account_holder TEXT DEFAULT '', account_number TEXT DEFAULT '', branch_code TEXT DEFAULT '', image_urls TEXT DEFAULT '[]', status TEXT NOT NULL DEFAULT 'pending', admin_notes TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  // Sandbox demo system
  `CREATE TABLE IF NOT EXISTS sandbox_overrides (seller_id TEXT PRIMARY KEY, analytics_json TEXT, finances_json TEXT, updated_at TEXT DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS seller_goals (id TEXT PRIMARY KEY, seller_id TEXT NOT NULL, month TEXT NOT NULL, revenue_target_zar REAL DEFAULT 0, orders_target INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(seller_id, month), FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE)`,
  // 0033 - Order management (admin)
  `CREATE TABLE IF NOT EXISTS order_events (id TEXT PRIMARY KEY, order_id TEXT NOT NULL, event_type TEXT NOT NULL, old_value TEXT, new_value TEXT, actor_id TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS order_notes (id TEXT PRIMARY KEY, order_id TEXT NOT NULL, admin_id TEXT, note TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS refunds (id TEXT PRIMARY KEY, order_id TEXT NOT NULL, ozow_refund_id TEXT, ozow_transaction_id TEXT, amount REAL NOT NULL, reason TEXT, status TEXT NOT NULL DEFAULT 'pending', notify_url TEXT, initiated_by TEXT, payload_json TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE)`,
  // 0032 - Competitions
  `CREATE TABLE IF NOT EXISTS competitions (id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), title TEXT NOT NULL, description TEXT, prize_1st REAL NOT NULL, prize_2nd REAL DEFAULT 0, prize_3rd REAL DEFAULT 0, currency TEXT NOT NULL DEFAULT 'ZAR', start_date TEXT NOT NULL, end_date TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', winner_1st_id TEXT, winner_2nd_id TEXT, winner_3rd_id TEXT, winner_1st_quote TEXT, winner_2nd_quote TEXT, winner_3rd_quote TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS competition_entries (id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), competition_id TEXT NOT NULL, seller_id TEXT NOT NULL, task_signup INTEGER NOT NULL DEFAULT 1, task_design INTEGER NOT NULL DEFAULT 0, task_website INTEGER NOT NULL DEFAULT 0, task_share_store INTEGER NOT NULL DEFAULT 0, task_referrals INTEGER NOT NULL DEFAULT 0, task_list_product INTEGER NOT NULL DEFAULT 0, bonus_social_share INTEGER NOT NULL DEFAULT 0, bonus_sale INTEGER NOT NULL DEFAULT 0, bonus_kyc INTEGER NOT NULL DEFAULT 0, total_referrals INTEGER NOT NULL DEFAULT 0, is_qualified INTEGER NOT NULL DEFAULT 0, entered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(competition_id, seller_id), FOREIGN KEY (competition_id) REFERENCES competitions(id) ON DELETE CASCADE, FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE)`,
  // 0052 - Refresh tokens (server-side rotation & revocation)
  `CREATE TABLE IF NOT EXISTS refresh_tokens (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, user_type TEXT NOT NULL CHECK(user_type IN ('seller','admin')), token_hash TEXT NOT NULL, expires_at TEXT NOT NULL, revoked_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  // 0056 - Mockup Bundle System
  `CREATE TABLE IF NOT EXISTS template_versions (id TEXT PRIMARY KEY, template_id TEXT NOT NULL, version INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'published', snapshot_json TEXT NOT NULL, notes TEXT, created_by TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), published_at TEXT NOT NULL DEFAULT (datetime('now')), FOREIGN KEY (template_id) REFERENCES product_templates(id) ON DELETE CASCADE, UNIQUE(template_id, version))`,
  `CREATE TABLE IF NOT EXISTS product_surfaces (id TEXT PRIMARY KEY, template_id TEXT NOT NULL, template_version_id TEXT, surface_key TEXT NOT NULL, display_name TEXT NOT NULL DEFAULT '', canvas_width INTEGER NOT NULL DEFAULT 500, canvas_height INTEGER NOT NULL DEFAULT 600, garment_bounds_json TEXT, print_area_json TEXT, safezone_json TEXT, anchor_json TEXT, export_config_json TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), FOREIGN KEY (template_id) REFERENCES product_templates(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS bundle_assets (id TEXT PRIMARY KEY, template_id TEXT NOT NULL, surface_id TEXT, view_name TEXT NOT NULL DEFAULT 'front', asset_type TEXT NOT NULL, variant_scope TEXT NOT NULL DEFAULT 'base', color_id TEXT, color_hex TEXT, r2_key TEXT NOT NULL, public_url TEXT, mime_type TEXT NOT NULL DEFAULT 'image/png', width INTEGER, height INTEGER, file_size INTEGER, bundle_version INTEGER NOT NULL DEFAULT 0, generation_job_id TEXT, metadata_json TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), FOREIGN KEY (template_id) REFERENCES product_templates(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS seller_designs (id TEXT PRIMARY KEY, seller_id TEXT NOT NULL, product_id TEXT, template_id TEXT, template_version_id TEXT, design_json TEXT, preview_front_url TEXT, preview_back_url TEXT, status TEXT NOT NULL DEFAULT 'draft', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS seller_design_surfaces (id TEXT PRIMARY KEY, seller_design_id TEXT NOT NULL, surface_id TEXT, surface_key TEXT NOT NULL DEFAULT 'front', design_surface_json TEXT, export_snapshot_json TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), FOREIGN KEY (seller_design_id) REFERENCES seller_designs(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS bundle_generation_jobs (id TEXT PRIMARY KEY, template_id TEXT NOT NULL, view_name TEXT NOT NULL DEFAULT 'front', source_r2_key TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', progress INTEGER NOT NULL DEFAULT 0, derived_assets_json TEXT, error_message TEXT, created_by TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), completed_at TEXT, FOREIGN KEY (template_id) REFERENCES product_templates(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS order_template_snapshots (id TEXT PRIMARY KEY, order_id TEXT NOT NULL UNIQUE, seller_design_id TEXT, template_id TEXT, template_version_id TEXT, variant_color TEXT, variant_size TEXT, surface_snapshot_json TEXT, geometry_snapshot_json TEXT, asset_refs_json TEXT, preview_refs_json TEXT, print_file_front_r2_key TEXT, print_file_back_r2_key TEXT, print_export_zip_url TEXT, export_status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT (datetime('now')), FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE)`,
  // 0059 - Supplier Selection Marketplace
  `CREATE TABLE IF NOT EXISTS partner_profiles (partner_id TEXT PRIMARY KEY REFERENCES printing_partners(id) ON DELETE CASCADE, logo_url TEXT, banner_url TEXT, description TEXT, short_bio TEXT, location_city TEXT, location_province TEXT, website_url TEXT, avg_rating REAL DEFAULT 0, review_count INTEGER DEFAULT 0, avg_fulfillment_days REAL DEFAULT 5, quality_tier TEXT NOT NULL DEFAULT 'standard' CHECK(quality_tier IN ('budget','standard','premium')), min_order_quantity INTEGER NOT NULL DEFAULT 1, max_daily_capacity INTEGER, featured INTEGER NOT NULL DEFAULT 0, profile_completed INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS partner_templates (id TEXT PRIMARY KEY, partner_id TEXT NOT NULL REFERENCES printing_partners(id) ON DELETE CASCADE, base_template_id TEXT REFERENCES product_templates(id) ON DELETE SET NULL, name TEXT NOT NULL, description TEXT, category TEXT NOT NULL DEFAULT 'tshirt', partner_price_zar REAL NOT NULL, shipping_price_zar REAL NOT NULL DEFAULT 80, estimated_days INTEGER NOT NULL DEFAULT 5, is_active INTEGER NOT NULL DEFAULT 1, is_approved INTEGER NOT NULL DEFAULT 0, quality_notes TEXT, min_order_qty INTEGER NOT NULL DEFAULT 1, canvas_width INTEGER NOT NULL DEFAULT 500, canvas_height INTEGER NOT NULL DEFAULT 600, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS partner_template_views (id TEXT PRIMARY KEY, partner_template_id TEXT NOT NULL REFERENCES partner_templates(id) ON DELETE CASCADE, view_name TEXT NOT NULL, mockup_url TEXT NOT NULL, safezone_json TEXT, garment_outline_json TEXT, sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS partner_template_colors (id TEXT PRIMARY KEY, partner_template_id TEXT NOT NULL REFERENCES partner_templates(id) ON DELETE CASCADE, color_name TEXT NOT NULL, hex_code TEXT NOT NULL, texture_url TEXT, in_stock INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS partner_template_sizes (id TEXT PRIMARY KEY, partner_template_id TEXT NOT NULL REFERENCES partner_templates(id) ON DELETE CASCADE, size_code TEXT NOT NULL, display_name TEXT NOT NULL, price_adjustment_zar REAL NOT NULL DEFAULT 0, in_stock INTEGER NOT NULL DEFAULT 1, sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS partner_reviews (id TEXT PRIMARY KEY, partner_id TEXT NOT NULL REFERENCES printing_partners(id) ON DELETE CASCADE, seller_id TEXT NOT NULL REFERENCES sellers(id) ON DELETE CASCADE, order_id TEXT REFERENCES orders(id), rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5), quality_rating INTEGER CHECK(quality_rating BETWEEN 1 AND 5), speed_rating INTEGER CHECK(speed_rating BETWEEN 1 AND 5), comment TEXT, is_verified INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE(order_id))`,
  `CREATE TABLE IF NOT EXISTS category_pricing_rules (id TEXT PRIMARY KEY, category TEXT NOT NULL UNIQUE, base_fee_zar REAL NOT NULL DEFAULT 15, commission_percent REAL NOT NULL DEFAULT 3, seller_fee_percent REAL NOT NULL DEFAULT 10, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  // 0060 - Order-gate, partner subscriptions, refund protection
  `CREATE TABLE IF NOT EXISTS partner_subscriptions (partner_id TEXT PRIMARY KEY REFERENCES printing_partners(id) ON DELETE CASCADE, plan_code TEXT NOT NULL DEFAULT 'trial', status TEXT NOT NULL DEFAULT 'active', billing_cycle TEXT NOT NULL DEFAULT 'monthly', amount_zar REAL NOT NULL DEFAULT 999, current_period_end TEXT, trial_ends_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS buyer_refund_history (id TEXT PRIMARY KEY, buyer_email TEXT NOT NULL, order_id TEXT NOT NULL, reason TEXT, amount REAL NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  // 0045 - Partner withdrawal requests
  `CREATE TABLE IF NOT EXISTS partner_withdrawal_requests (id TEXT PRIMARY KEY, partner_id TEXT NOT NULL REFERENCES printing_partners(id), amount REAL NOT NULL CHECK(amount > 0), bank_name TEXT, account_number_masked TEXT, status TEXT NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','approved','paid','rejected')), admin_notes TEXT, requested_at TEXT NOT NULL DEFAULT (datetime('now')), reviewed_at TEXT, paid_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  // Seller blog posts
  `CREATE TABLE IF NOT EXISTS blog_posts (id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), seller_id TEXT NOT NULL, title TEXT NOT NULL, slug TEXT NOT NULL, content TEXT NOT NULL DEFAULT '', excerpt TEXT DEFAULT '', cover_image_url TEXT, status TEXT NOT NULL DEFAULT 'draft', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), published_at TEXT, FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE, UNIQUE(seller_id, slug))`,
  // Seller email subscribers
  `CREATE TABLE IF NOT EXISTS email_subscribers (id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), seller_id TEXT NOT NULL, email TEXT NOT NULL, name TEXT DEFAULT '', subscribed_at TEXT NOT NULL DEFAULT (datetime('now')), unsubscribed_at TEXT, FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE, UNIQUE(seller_id, email))`,
  // Buyer referral tracking
  `CREATE TABLE IF NOT EXISTS buyer_referrals (id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), referrer_email TEXT NOT NULL, referred_email TEXT NOT NULL, store_slug TEXT NOT NULL, discount_code TEXT NOT NULL UNIQUE, discount_amount REAL NOT NULL DEFAULT 20, referrer_used INTEGER DEFAULT 0, referred_used INTEGER DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  // Buyer wishlist
  `CREATE TABLE IF NOT EXISTS wishlist_items (id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), buyer_email TEXT NOT NULL, product_id TEXT NOT NULL, store_slug TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE(buyer_email, product_id), FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE)`,
  // 0061 - Web Push subscriptions
  `CREATE TABLE IF NOT EXISTS push_subscriptions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, user_type TEXT NOT NULL DEFAULT 'seller', endpoint TEXT NOT NULL UNIQUE, auth_key TEXT NOT NULL, p256dh_key TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  // Product collections (required by products.ts collection assignment)
  `CREATE TABLE IF NOT EXISTS product_collections (id TEXT PRIMARY KEY, seller_id TEXT NOT NULL, name TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS product_collection_items (id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), collection_id TEXT NOT NULL, product_id TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (collection_id) REFERENCES product_collections(id) ON DELETE CASCADE, FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE, UNIQUE(collection_id, product_id))`,
  // Competition daily challenges
  `CREATE TABLE IF NOT EXISTS competition_daily_claims (id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), competition_id TEXT NOT NULL, seller_id TEXT NOT NULL, claim_date TEXT NOT NULL, challenge_type TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), FOREIGN KEY (competition_id) REFERENCES competitions(id) ON DELETE CASCADE, FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE, UNIQUE(competition_id, seller_id, claim_date))`,
];

const alterStatements: string[] = [
  // 0007
  "ALTER TABLE sellers ADD COLUMN store_slug TEXT",
  "ALTER TABLE sellers ADD COLUMN name TEXT DEFAULT ''",
  // 0007 storefront theme columns
  "ALTER TABLE storefront_settings ADD COLUMN logo_url TEXT",
  "ALTER TABLE storefront_settings ADD COLUMN primary_color TEXT DEFAULT '#4f46e5'",
  "ALTER TABLE storefront_settings ADD COLUMN secondary_color TEXT DEFAULT '#7c3aed'",
  "ALTER TABLE storefront_settings ADD COLUMN font_family TEXT DEFAULT 'Inter'",
  "ALTER TABLE storefront_settings ADD COLUMN template_id TEXT DEFAULT 'starter'",
  // 0008 seller theme columns
  "ALTER TABLE sellers ADD COLUMN logo_url TEXT",
  "ALTER TABLE sellers ADD COLUMN primary_color TEXT DEFAULT '#4f46e5'",
  "ALTER TABLE sellers ADD COLUMN secondary_color TEXT DEFAULT '#7c3aed'",
  "ALTER TABLE sellers ADD COLUMN font_family TEXT DEFAULT 'Inter'",
  "ALTER TABLE sellers ADD COLUMN template_id TEXT DEFAULT 'starter'",
  "ALTER TABLE sellers ADD COLUMN gradient_enabled INTEGER DEFAULT 1",
  "ALTER TABLE sellers ADD COLUMN background_pattern TEXT DEFAULT ''",
  "ALTER TABLE sellers ADD COLUMN hero_subtitle TEXT DEFAULT ''",
  "ALTER TABLE sellers ADD COLUMN hero_cta_text TEXT DEFAULT 'Shop Now'",
  "ALTER TABLE sellers ADD COLUMN products_title TEXT DEFAULT 'Products'",
  "ALTER TABLE sellers ADD COLUMN favicon_url TEXT",
  "ALTER TABLE sellers ADD COLUMN seo_description TEXT DEFAULT ''",
  "ALTER TABLE sellers ADD COLUMN og_image_url TEXT",
  // 0009
  "ALTER TABLE sellers ADD COLUMN password_hash TEXT",
  "ALTER TABLE admin_users ADD COLUMN passphrase_hash TEXT",
  // 0010
  "ALTER TABLE products ADD COLUMN tshirt_color TEXT NOT NULL DEFAULT 'White'",
  // 0011
  "ALTER TABLE sellers ADD COLUMN menu_style TEXT NOT NULL DEFAULT 'default'",
  "ALTER TABLE sellers ADD COLUMN footer_style TEXT NOT NULL DEFAULT 'classic'",
  "ALTER TABLE sellers ADD COLUMN footer_tagline TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE sellers ADD COLUMN card_style TEXT NOT NULL DEFAULT 'rounded'",
  "ALTER TABLE sellers ADD COLUMN card_shadow TEXT NOT NULL DEFAULT 'medium'",
  "ALTER TABLE sellers ADD COLUMN banner_overlay REAL NOT NULL DEFAULT 0.0",
  // 0013
  "ALTER TABLE seller_assets ADD COLUMN data_base64 TEXT",
  // 0014
  "ALTER TABLE products ADD COLUMN sellable_colors TEXT DEFAULT '[\"#FFFFFF\",\"#1A1A1A\"]'",
  "ALTER TABLE products ADD COLUMN preview_color TEXT DEFAULT '#1A1A1A'",
  "ALTER TABLE orders ADD COLUMN tshirt_color TEXT DEFAULT '#FFFFFF'",
  // 0015
  "ALTER TABLE products ADD COLUMN design_json TEXT DEFAULT NULL",
  // 0016 + 0018
  "ALTER TABLE sellers ADD COLUMN reset_token TEXT DEFAULT NULL",
  "ALTER TABLE sellers ADD COLUMN reset_token_expires DATETIME DEFAULT NULL",
  "ALTER TABLE sellers ADD COLUMN is_email_verified BOOLEAN DEFAULT FALSE",
  "ALTER TABLE sellers ADD COLUMN email_verification_token TEXT DEFAULT NULL",
  "ALTER TABLE sellers ADD COLUMN kyc_status TEXT DEFAULT 'pending'",
  "ALTER TABLE sellers ADD COLUMN bank_details TEXT",
  // 0020
  "ALTER TABLE orders ADD COLUMN buyer_name TEXT",
  "ALTER TABLE orders ADD COLUMN buyer_phone TEXT",
  "ALTER TABLE orders ADD COLUMN shipping_address TEXT",
  // 0021
  "ALTER TABLE products ADD COLUMN design_json_back TEXT DEFAULT NULL",
  "ALTER TABLE products ADD COLUMN design_image_url_back TEXT DEFAULT NULL",
  "ALTER TABLE products ADD COLUMN mockup_image_url_front TEXT DEFAULT NULL",
  "ALTER TABLE products ADD COLUMN mockup_image_url_back TEXT DEFAULT NULL",
  // 0022
  "ALTER TABLE sellers ADD COLUMN paid_theme_config TEXT DEFAULT '{}'",
  // 0023
  "ALTER TABLE orders ADD COLUMN vat_amount REAL NOT NULL DEFAULT 0",
  "ALTER TABLE orders ADD COLUMN shipping_amount REAL NOT NULL DEFAULT 0",
  "ALTER TABLE orders ADD COLUMN balance_released INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE sellers ADD COLUMN referred_by_code TEXT DEFAULT NULL",
  // 0024/0025
  "ALTER TABLE orders ADD COLUMN tshirt_size TEXT DEFAULT 'M'",
  // additional from /dev/migrate handler
  "ALTER TABLE admin_users ADD COLUMN name TEXT DEFAULT 'Admin'",
  // 0028 - Custom domain support
  "ALTER TABLE sellers ADD COLUMN custom_domain TEXT",
  // 0030 - Product enhancements
  "ALTER TABLE products ADD COLUMN description TEXT DEFAULT ''",
  "ALTER TABLE products ADD COLUMN template_id TEXT DEFAULT NULL",
  "ALTER TABLE products ADD COLUMN available_sizes TEXT DEFAULT '[\"S\",\"M\",\"L\",\"XL\",\"2XL\",\"3XL\"]'",
  "ALTER TABLE products ADD COLUMN design_json_previous TEXT DEFAULT NULL",
  "ALTER TABLE product_templates ADD COLUMN base_price_zar REAL DEFAULT NULL",
  // KYC document columns
  "ALTER TABLE kyc_profiles ADD COLUMN id_document_key TEXT DEFAULT NULL",
  "ALTER TABLE kyc_profiles ADD COLUMN selfie_key TEXT DEFAULT NULL",
  "ALTER TABLE kyc_profiles ADD COLUMN rejection_reason TEXT DEFAULT NULL",
  "ALTER TABLE kyc_profiles ADD COLUMN full_name TEXT DEFAULT NULL",
  "ALTER TABLE kyc_profiles ADD COLUMN id_number TEXT DEFAULT NULL",
  // 0031 - AI credits paid template columns
  "ALTER TABLE product_templates ADD COLUMN is_free INTEGER NOT NULL DEFAULT 1",
  "ALTER TABLE product_templates ADD COLUMN price_zar REAL DEFAULT NULL",
  // Custom domain purchase flags
  "ALTER TABLE sellers ADD COLUMN custom_domain_purchased INTEGER DEFAULT 0",
  "ALTER TABLE sellers ADD COLUMN custom_domain_disabled INTEGER DEFAULT 0",
  // Subscription downgrade auto-draft tracking
  "ALTER TABLE products ADD COLUMN auto_drafted_at TEXT DEFAULT NULL",
  // Subscription theme save/restore
  "ALTER TABLE sellers ADD COLUMN saved_template_id TEXT DEFAULT NULL",
  // Ozow transaction tracking for refunds
  "ALTER TABLE orders ADD COLUMN ozow_transaction_id TEXT DEFAULT NULL",
  // Order tracking / fulfillment
  "ALTER TABLE orders ADD COLUMN tracking_number TEXT DEFAULT NULL",
  "ALTER TABLE orders ADD COLUMN courier TEXT DEFAULT NULL",
  // (AI credit purchases / generation log ALTERs removed — tables dropped by
  // migration 0062_drop_ai_tables.)
  // 0057 - Fix bundle_assets uniqueness
  "ALTER TABLE bundle_assets ADD COLUMN variant_scope TEXT NOT NULL DEFAULT 'base'",
  "ALTER TABLE bundle_assets ADD COLUMN generation_job_id TEXT",
  // 0056 - Mockup bundle system: extend product_templates
  "ALTER TABLE product_templates ADD COLUMN current_version INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE product_templates ADD COLUMN published_at TEXT",
  "ALTER TABLE product_templates ADD COLUMN category TEXT NOT NULL DEFAULT 'tshirt'",
  "ALTER TABLE product_templates ADD COLUMN slug TEXT",
  "ALTER TABLE product_templates ADD COLUMN status TEXT NOT NULL DEFAULT 'draft'",
  "ALTER TABLE product_templates ADD COLUMN canvas_width INTEGER NOT NULL DEFAULT 500",
  "ALTER TABLE product_templates ADD COLUMN canvas_height INTEGER NOT NULL DEFAULT 600",
  // Sandbox demo system
  "ALTER TABLE sellers ADD COLUMN is_sandbox INTEGER DEFAULT 0",
  // Partner orders: shipping reimbursement
  "ALTER TABLE partner_orders ADD COLUMN shipping_amount REAL NOT NULL DEFAULT 0",
  // Refund requests: buyer phone number
  "ALTER TABLE refund_requests ADD COLUMN buyer_phone TEXT DEFAULT ''",
  // Withdrawals: payment reference tracking
  "ALTER TABLE withdrawal_requests ADD COLUMN payment_reference TEXT DEFAULT NULL",
  // Sandbox: unified data blob
  "ALTER TABLE sandbox_overrides ADD COLUMN data_json TEXT DEFAULT NULL",
  // Printing partners: banking details
  "ALTER TABLE printing_partners ADD COLUMN bank_name TEXT",
  "ALTER TABLE printing_partners ADD COLUMN account_number TEXT",
  "ALTER TABLE printing_partners ADD COLUMN account_number_masked TEXT",
  // Product reviews: buyer info
  "ALTER TABLE product_reviews ADD COLUMN buyer_name TEXT DEFAULT ''",
  "ALTER TABLE product_reviews ADD COLUMN buyer_email TEXT DEFAULT ''",
  // Onboarding wizard
  "ALTER TABLE sellers ADD COLUMN onboarding_step INTEGER DEFAULT 0",
  "ALTER TABLE sellers ADD COLUMN onboarding_completed_at TEXT DEFAULT NULL",
  // 0059 - Supplier Selection Marketplace
  "ALTER TABLE products ADD COLUMN partner_id TEXT DEFAULT NULL",
  "ALTER TABLE products ADD COLUMN partner_template_id TEXT DEFAULT NULL",
  // Batch sample orders
  "ALTER TABLE orders ADD COLUMN batch_ref TEXT DEFAULT NULL",
  // Product tags, source tracking
  "ALTER TABLE products ADD COLUMN tags TEXT DEFAULT '[]'",
  "ALTER TABLE products ADD COLUMN source TEXT DEFAULT 'original'",
  "ALTER TABLE products ADD COLUMN source_template_id TEXT DEFAULT NULL",
  "ALTER TABLE orders ADD COLUMN partner_id TEXT DEFAULT NULL",
  "ALTER TABLE orders ADD COLUMN partner_template_id TEXT DEFAULT NULL",
  "ALTER TABLE orders ADD COLUMN partner_price_at_order REAL DEFAULT NULL",
  "ALTER TABLE orders ADD COLUMN order_group_id TEXT DEFAULT NULL",
  "ALTER TABLE printing_partners ADD COLUMN can_create_templates INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE printing_partners ADD COLUMN commission_rate_override REAL DEFAULT NULL",
  // 0060 - Order-gate, partner subscriptions, refund protection
  "ALTER TABLE orders ADD COLUMN funds_cleared_at TEXT DEFAULT NULL",
  "ALTER TABLE orders ADD COLUMN refund_eligible_until TEXT DEFAULT NULL",
  "ALTER TABLE orders ADD COLUMN delivery_confirmed_at TEXT DEFAULT NULL",
  "ALTER TABLE partner_orders ADD COLUMN payout_status TEXT DEFAULT 'pending'",
  "ALTER TABLE partner_orders ADD COLUMN payout_at TEXT DEFAULT NULL",
  // 0063 - Thumbhash blur placeholder for instant-load product cards
  "ALTER TABLE products ADD COLUMN thumbhash TEXT DEFAULT NULL",
  // 0064 - Preset mockup variants (plan #3 + #4 + #29). Storefront tiles and
  // PDP hero now load right-sized images instead of 3000×3600 full mockups.
  "ALTER TABLE products ADD COLUMN mockup_card_url_front TEXT DEFAULT NULL",
  "ALTER TABLE products ADD COLUMN mockup_hero_url_front TEXT DEFAULT NULL",
  // 0065 - Dedicated 1200×630 OG/social-share image per product (plan #8).
  "ALTER TABLE products ADD COLUMN og_image_url TEXT DEFAULT NULL",
  // Checkout idempotency — client-supplied key stored on the order row so a
  // double-submitted /checkout returns the same order instead of creating a
  // duplicate. Paired with a UNIQUE index below.
  "ALTER TABLE orders ADD COLUMN idempotency_key TEXT DEFAULT NULL",
  // 0067 - Reviews feature completion (plan1.md M1). Additive columns so
  // the half-built reviews flow can support verified-purchase badges,
  // admin moderation, photo thumbs, helpful-votes, and magic-link
  // submission.
  "ALTER TABLE product_reviews ADD COLUMN verified_purchase INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE product_reviews ADD COLUMN photo_url TEXT DEFAULT NULL",
  "ALTER TABLE product_reviews ADD COLUMN helpful_count INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE product_reviews ADD COLUMN status TEXT NOT NULL DEFAULT 'published'",
  "ALTER TABLE product_reviews ADD COLUMN review_token TEXT",
  "ALTER TABLE orders ADD COLUMN review_request_sent_at TEXT DEFAULT NULL",
];

// 0066 - AI Mockup Wizard (admin-only garment template generation).
// These are additive CREATE TABLE IF NOT EXISTS statements that belong in
// the same idempotent path as `createStatements` above, but they depend on
// admin_users + product_templates so we append them here separately.
const aiMockupWizardStatements: string[] = [
  `CREATE TABLE IF NOT EXISTS garment_generation_jobs (
    id TEXT PRIMARY KEY,
    template_id TEXT NOT NULL,
    created_by TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    config_json TEXT NOT NULL,
    total_tiles INTEGER NOT NULL DEFAULT 0,
    completed_tiles INTEGER NOT NULL DEFAULT 0,
    failed_tiles INTEGER NOT NULL DEFAULT 0,
    total_cost_usd REAL NOT NULL DEFAULT 0,
    error_message TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    completed_at TEXT,
    FOREIGN KEY (template_id) REFERENCES product_templates(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES admin_users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS garment_generation_tiles (
    id TEXT PRIMARY KEY,
    job_id TEXT NOT NULL,
    color_hex TEXT NOT NULL,
    view TEXT NOT NULL,
    provider TEXT NOT NULL DEFAULT 'openai-gpt-image-1',
    prompt TEXT NOT NULL,
    image_url TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    cost_usd REAL NOT NULL DEFAULT 0,
    error_message TEXT,
    retry_of TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    completed_at TEXT,
    FOREIGN KEY (job_id) REFERENCES garment_generation_jobs(id) ON DELETE CASCADE,
    FOREIGN KEY (retry_of) REFERENCES garment_generation_tiles(id) ON DELETE SET NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_ggj_template ON garment_generation_jobs (template_id)`,
  `CREATE INDEX IF NOT EXISTS idx_ggj_status ON garment_generation_jobs (status)`,
  `CREATE INDEX IF NOT EXISTS idx_ggj_created_at ON garment_generation_jobs (created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_ggt_job ON garment_generation_tiles (job_id)`,
  `CREATE INDEX IF NOT EXISTS idx_ggt_status ON garment_generation_tiles (status)`,
];

const aiMockupWizardSettingsSeeds: string[] = [
  `INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('ai_mockup_daily_cap_usd', '20')`,
  `INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('openai_image_cost_usd', '0.19')`,
];

const indexStatements: string[] = [
  "CREATE INDEX IF NOT EXISTS idx_products_seller_id ON products (seller_id)",
  "CREATE INDEX IF NOT EXISTS idx_orders_ref ON orders(order_ref)",
  "CREATE INDEX IF NOT EXISTS idx_orders_seller ON orders(seller_id)",
  "CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id)",
  "CREATE INDEX IF NOT EXISTS idx_withdrawals_seller ON withdrawal_requests(seller_id)",
  "CREATE INDEX IF NOT EXISTS idx_fulfillment_order_id ON fulfillment_events(order_id)",
  "CREATE INDEX IF NOT EXISTS idx_storefront_seller_id ON storefront_settings(seller_id)",
  "CREATE INDEX IF NOT EXISTS idx_coupons_seller_id ON seller_coupons(seller_id)",
  "CREATE INDEX IF NOT EXISTS idx_referral_seller_id ON referral_codes(seller_id)",
  "CREATE INDEX IF NOT EXISTS idx_referral_events_code ON referral_events(referral_code_id)",
  "CREATE INDEX IF NOT EXISTS idx_product_reviews_product_id ON product_reviews(product_id)",
  "CREATE INDEX IF NOT EXISTS idx_seller_assets_seller_id ON seller_assets(seller_id)",
  "CREATE INDEX IF NOT EXISTS idx_storefront_templates_seller_id ON storefront_templates(seller_id)",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_sellers_store_slug ON sellers(store_slug)",
  "CREATE INDEX IF NOT EXISTS idx_page_views_seller ON page_views(seller_id, viewed_at)",
  "CREATE INDEX IF NOT EXISTS idx_page_views_date ON page_views(viewed_at)",
  "CREATE INDEX IF NOT EXISTS idx_checkout_events_seller ON checkout_events(seller_id, created_at)",
  "CREATE INDEX IF NOT EXISTS idx_checkout_events_type ON checkout_events(event_type, created_at)",
  "CREATE INDEX IF NOT EXISTS idx_audit_log_date ON audit_log(created_at)",
  "CREATE INDEX IF NOT EXISTS idx_rate_limit ON rate_limit_log(key, ts)",
  "CREATE INDEX IF NOT EXISTS idx_orders_seller_date_status ON orders(seller_id, created_at, status)",
  "CREATE INDEX IF NOT EXISTS idx_checkout_events_seller_date ON checkout_events(seller_id, created_at)",
  "CREATE INDEX IF NOT EXISTS idx_audit_log_admin ON audit_log(admin_id, created_at)",
  "CREATE INDEX IF NOT EXISTS idx_orders_product_id ON orders(product_id, status)",
  "CREATE INDEX IF NOT EXISTS idx_products_updated_at ON products(updated_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_products_seller_updated ON products(seller_id, updated_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_storefront_audit_seller ON storefront_audit_log(seller_id)",
  "CREATE INDEX IF NOT EXISTS idx_storefront_audit_created ON storefront_audit_log(created_at)",
  "CREATE INDEX IF NOT EXISTS idx_stp_seller ON seller_theme_purchases(seller_id)",
  "CREATE INDEX IF NOT EXISTS idx_stp_theme ON seller_theme_purchases(theme_id)",
  "CREATE INDEX IF NOT EXISTS idx_ref_comm_referrer ON referral_commissions(referrer_seller_id)",
  "CREATE INDEX IF NOT EXISTS idx_ref_comm_referred ON referral_commissions(referred_seller_id)",
  "CREATE INDEX IF NOT EXISTS idx_notifications_seller ON notifications(seller_id)",
  "CREATE INDEX IF NOT EXISTS idx_notifications_unread ON notifications(seller_id, read)",
  "CREATE INDEX IF NOT EXISTS idx_webhook_processed_endpoint ON webhook_processed(endpoint)",
  "CREATE INDEX IF NOT EXISTS idx_webhook_processed_at ON webhook_processed(processed_at)",
  "CREATE INDEX IF NOT EXISTS idx_orders_seller_status ON orders(seller_id, status)",
  "CREATE INDEX IF NOT EXISTS idx_orders_seller_created ON orders(seller_id, created_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(status, created_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_products_seller_created ON products(seller_id, created_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_page_views_seller_date ON page_views(seller_id, viewed_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_notifications_seller_read ON notifications(seller_id, read, created_at DESC)",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_sellers_custom_domain ON sellers(custom_domain) WHERE custom_domain IS NOT NULL",
  "CREATE INDEX IF NOT EXISTS idx_ledger_seller ON ledger_entries(seller_id, created_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_ledger_type ON ledger_entries(type, created_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_ledger_ref ON ledger_entries(reference_type, reference_id)",
  "CREATE INDEX IF NOT EXISTS idx_product_views_template ON product_views(template_id)",
  "CREATE INDEX IF NOT EXISTS idx_fabric_palettes_template ON fabric_palettes(template_id)",
  "CREATE INDEX IF NOT EXISTS idx_template_sizes_template ON template_sizes(template_id, sort_order)",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_template_mockups_unique ON template_mockups(template_id, view_name, color_id)",
  "CREATE INDEX IF NOT EXISTS idx_template_mockups_template ON template_mockups(template_id)",
  "CREATE INDEX IF NOT EXISTS idx_products_template_id ON products(template_id)",
  // Printing Partner Portal indexes
  "CREATE INDEX IF NOT EXISTS idx_partner_product_prices_partner ON partner_product_prices(partner_id)",
  "CREATE INDEX IF NOT EXISTS idx_partner_orders_partner ON partner_orders(partner_id)",
  "CREATE INDEX IF NOT EXISTS idx_partner_orders_order ON partner_orders(order_id)",
  "CREATE INDEX IF NOT EXISTS idx_partner_payments_partner ON partner_payments(partner_id)",
  // (AI Credit System indexes removed — tables dropped by 0062.)
  "CREATE INDEX IF NOT EXISTS idx_seller_template_purchases_seller ON seller_template_purchases(seller_id)",
  "CREATE INDEX IF NOT EXISTS idx_seller_template_purchases_template ON seller_template_purchases(template_id)",
  // Competition indexes
  "CREATE INDEX IF NOT EXISTS idx_comp_entries_comp ON competition_entries(competition_id)",
  "CREATE INDEX IF NOT EXISTS idx_comp_entries_seller ON competition_entries(seller_id)",
  "CREATE INDEX IF NOT EXISTS idx_competitions_status ON competitions(status)",
  // Order management indexes
  "CREATE INDEX IF NOT EXISTS idx_order_events_order ON order_events(order_id)",
  "CREATE INDEX IF NOT EXISTS idx_order_notes_order ON order_notes(order_id)",
  "CREATE INDEX IF NOT EXISTS idx_refunds_order ON refunds(order_id)",
  "CREATE INDEX IF NOT EXISTS idx_refunds_ozow ON refunds(ozow_refund_id)",
  // Performance indexes for frequently queried columns
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_sellers_email ON sellers(email)",
  // Checkout idempotency: one order per (buyer, idempotency_key). Partial
  // index skips rows without a key so legacy orders don't collide.
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idem ON orders(buyer_email, idempotency_key) WHERE idempotency_key IS NOT NULL",
  // 0067 - Reviews indexes. Magic-link lookup uses a partial unique index
  // so only tokenised rows are indexed (keeps the index tiny). PDP list
  // query reads by (product_id, status). Scheduled worker finds review-
  // eligible orders via (delivery_confirmed_at, review_request_sent_at).
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_pr_token ON product_reviews(review_token) WHERE review_token IS NOT NULL",
  "CREATE INDEX IF NOT EXISTS idx_pr_product_status ON product_reviews(product_id, status, created_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_orders_review_eligible ON orders(delivery_confirmed_at, review_request_sent_at) WHERE delivery_confirmed_at IS NOT NULL AND review_request_sent_at IS NULL",
  "CREATE INDEX IF NOT EXISTS idx_orders_buyer_email ON orders(buyer_email)",
  "CREATE INDEX IF NOT EXISTS idx_orders_ozow_txn ON orders(ozow_transaction_id)",
  "CREATE INDEX IF NOT EXISTS idx_payments_provider_ref ON payments(provider_reference)",
  // Query optimization: status-based lookups and cursor pagination
  "CREATE INDEX IF NOT EXISTS idx_products_status ON products(status)",
  "CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status)",
  "CREATE INDEX IF NOT EXISTS idx_orders_seller_updated ON orders(seller_id, updated_at)",
  "CREATE INDEX IF NOT EXISTS idx_products_seller_updated ON products(seller_id, updated_at)",
  // Refresh token indexes
  "CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens(user_id, user_type)",
  "CREATE INDEX IF NOT EXISTS idx_refresh_tokens_hash ON refresh_tokens(token_hash)",
  // Design marketplace indexes
  "CREATE INDEX IF NOT EXISTS idx_dm_status ON design_marketplace(status)",
  "CREATE INDEX IF NOT EXISTS idx_dm_seller ON design_marketplace(seller_id)",
  "CREATE INDEX IF NOT EXISTS idx_dm_category ON design_marketplace(category)",
  "CREATE INDEX IF NOT EXISTS idx_dmp_buyer ON design_marketplace_purchases(buyer_id)",
  "CREATE INDEX IF NOT EXISTS idx_dmp_template ON design_marketplace_purchases(template_id)",
  "CREATE INDEX IF NOT EXISTS idx_refund_requests_ref ON refund_requests(order_ref)",
  "CREATE INDEX IF NOT EXISTS idx_refund_requests_status ON refund_requests(status)",
  // Mockup bundle system indexes
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_bundle_assets_unique ON bundle_assets(template_id, view_name, asset_type, variant_scope)",
  "CREATE INDEX IF NOT EXISTS idx_bundle_gen_jobs_template ON bundle_generation_jobs(template_id, status)",
  "CREATE INDEX IF NOT EXISTS idx_template_versions_template ON template_versions(template_id, version)",
  "CREATE INDEX IF NOT EXISTS idx_product_surfaces_template ON product_surfaces(template_id)",
  "CREATE INDEX IF NOT EXISTS idx_bundle_assets_template ON bundle_assets(template_id, view_name)",
  "CREATE INDEX IF NOT EXISTS idx_bundle_assets_surface ON bundle_assets(surface_id)",
  "CREATE INDEX IF NOT EXISTS idx_seller_designs_seller ON seller_designs(seller_id, created_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_seller_designs_template ON seller_designs(template_id)",
  "CREATE INDEX IF NOT EXISTS idx_seller_design_surfaces_design ON seller_design_surfaces(seller_design_id)",
  "CREATE INDEX IF NOT EXISTS idx_order_snapshots_order ON order_template_snapshots(order_id)",
  "CREATE INDEX IF NOT EXISTS idx_order_snapshots_version ON order_template_snapshots(template_version_id)",
  // Supplier Marketplace indexes
  "CREATE INDEX IF NOT EXISTS idx_partner_templates_partner ON partner_templates(partner_id)",
  "CREATE INDEX IF NOT EXISTS idx_partner_templates_base ON partner_templates(base_template_id)",
  "CREATE INDEX IF NOT EXISTS idx_partner_templates_category ON partner_templates(category, is_active, is_approved)",
  "CREATE INDEX IF NOT EXISTS idx_ptv_partner_template ON partner_template_views(partner_template_id)",
  "CREATE INDEX IF NOT EXISTS idx_ptc_partner_template ON partner_template_colors(partner_template_id)",
  "CREATE INDEX IF NOT EXISTS idx_pts_partner_template ON partner_template_sizes(partner_template_id)",
  "CREATE INDEX IF NOT EXISTS idx_partner_reviews_partner ON partner_reviews(partner_id)",
  // Order-gate + refund protection indexes
  "CREATE INDEX IF NOT EXISTS idx_buyer_refund_email ON buyer_refund_history(buyer_email, created_at)",
  "CREATE INDEX IF NOT EXISTS idx_orders_funds_cleared ON orders(funds_cleared_at, status)",
  "CREATE INDEX IF NOT EXISTS idx_push_subs_user ON push_subscriptions(user_id, user_type)",
];

const seedInserts: string[] = [
  // Admin seed is handled below via env var — no hardcoded credentials in source
  "INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('hold_period_days', '14')",
  "INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('platform_fee_percent', '15')",
  "INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('withdrawal_min_zar', '100')",
  "INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('supported_colors', 'White,Black')",
  "INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('supported_garments', 'Unisex Crew Neck Tee')",
  "INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('shipping_flat_zar', '100')",
  "INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('vat_rate_percent', '15')",
  "INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('base_price_zar', '231')",
  "INSERT OR IGNORE INTO platform_policies (id) VALUES ('default')",
  "INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('smtp_host', 'smtp.secureserver.net')",
  "INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('smtp_port', '465')",
  "INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('smtp_user', 'info@zomieks.com')",
  "INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('smtp_pass', '')",
  "INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('ozow_site_code', '')",
  "INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('ozow_private_key', '')",
  "INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('ozow_api_key', '')",
  "INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('ozow_is_test', 'true')",
  // Default AI config
  `INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('ai_config', '{"enabled":false,"openai_api_key":"","anthropic_api_key":"","models":[{"id":"gpt-image-mini","provider":"openai","model":"gpt-image-1-mini","label":"Quick (Fast & Cheap)","credits":1,"quality":"medium","enabled":true,"cost_usd":0.015},{"id":"gpt-image-1","provider":"openai","model":"gpt-image-1","label":"Standard","credits":3,"quality":"medium","enabled":true,"cost_usd":0.07},{"id":"gpt-image-1-hd","provider":"openai","model":"gpt-image-1","label":"HD (Best Quality)","credits":5,"quality":"high","enabled":true,"cost_usd":0.167},{"id":"gpt-image-1.5","provider":"openai","model":"gpt-image-1.5","label":"Latest (GPT 1.5)","credits":7,"quality":"high","enabled":true,"cost_usd":0.2},{"id":"claude-haiku-svg","provider":"anthropic","model":"claude-haiku-4-5-20251001","label":"Claude Haiku (SVG Art)","credits":1,"quality":"svg","enabled":true,"cost_usd":0.01},{"id":"claude-sonnet-svg","provider":"anthropic","model":"claude-sonnet-4-6","label":"Claude Sonnet (SVG Art)","credits":2,"quality":"svg","enabled":true,"cost_usd":0.03}],"credit_packs":[{"id":"starter","name":"Starter","credits":50,"price_zar":99},{"id":"popular","name":"Popular","credits":150,"price_zar":249},{"id":"pro","name":"Pro Pack","credits":500,"price_zar":699},{"id":"mega","name":"Mega Pack","credits":1000,"price_zar":1199}],"free_monthly_credits_pro":200,"max_prompt_length":1000,"usd_to_zar_rate":16.3}')`,
  // Free themes
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('starter', 'Starter', 'Clean and simple', 1, 0, 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', '[]', 1)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('bold', 'Bold', 'High contrast layout', 1, 0, 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)', '[]', 2)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('minimal', 'Minimal', 'Elegant whitespace design', 1, 0, 'linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)', '[]', 3)",
  // Paid themes — Wave 2
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('aurora', 'Aurora Borealis', 'Ethereal northern lights with gradient shifts', 0, 249, 'linear-gradient(135deg, #06b6d4 0%, #a855f7 50%, #0c0a1a 100%)', '[\"animated-bg\",\"scroll-animations\"]', 21)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('brutalist', 'Brutalist', 'Raw anti-design with bold borders and contrast', 0, 199, 'linear-gradient(135deg, #f5f5f5 0%, #000000 50%, #ff0000 100%)', '[\"hover-invert\",\"scroll-animations\"]', 22)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('tokyo-night', 'Tokyo Night', 'Cyberpunk neon with electric glow effects', 0, 349, 'linear-gradient(135deg, #0d0d1a 0%, #ff007f 50%, #00e5ff 100%)', '[\"marquee\",\"animated-bg\",\"scroll-animations\"]', 23)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('art-deco', 'Art Deco', '1920s geometric elegance with gold accents', 0, 299, 'linear-gradient(135deg, #0a0a14 0%, #d4a843 50%, #1a1a2e 100%)', '[\"scroll-animations\",\"hover-zoom\"]', 24)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('tropical', 'Tropical', 'Vibrant island vibes with warm lush gradients', 0, 249, 'linear-gradient(135deg, #ff6b6b 0%, #48c6ef 50%, #fff8f0 100%)', '[\"particles\",\"scroll-animations\"]', 25)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('dark-mode-pro', 'Dark Mode Pro', 'Pure OLED-black with electric accent glow', 0, 299, 'linear-gradient(135deg, #000000 0%, #7b61ff 50%, #00ff88 100%)', '[\"glass-cards\",\"scroll-animations\",\"hover-zoom\"]', 26)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('magazine', 'Magazine', 'Editorial spreads with featured hero typography', 0, 349, 'linear-gradient(135deg, #faf7f2 0%, #1a1a1a 50%, #c41e3a 100%)', '[\"featured-product\",\"magazine-layout\",\"drop-caps\"]', 27)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('gradient-mesh', 'Gradient Mesh', 'Flowing mesh gradients with frosted glass UI', 0, 349, 'linear-gradient(135deg, #667eea 0%, #f97316 50%, #1a1033 100%)', '[\"animated-bg\",\"glass-cards\",\"scroll-animations\"]', 28)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('pop-art', 'Pop Art', 'Bold comic-inspired with halftone pop effects', 0, 249, 'linear-gradient(135deg, #ffd700 0%, #ff1493 50%, #fff5e6 100%)', '[\"hover-invert\",\"scroll-animations\",\"stagger\"]', 29)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('zen', 'Zen', 'Minimalist Japanese zen with whitespace mastery', 0, 199, 'linear-gradient(135deg, #faf8f5 0%, #2d5016 50%, #8b7355 100%)', '[\"scroll-animations\",\"particles\"]', 30)",
  // Free themes — Wave 2 (10 additional)
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('coastal', 'Coastal', 'Beach-inspired soft blues and sandy whites', 1, 0, 'linear-gradient(135deg, #bae6fd 0%, #38bdf8 50%, #f0f9ff 100%)', '[]', 11)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('midnight', 'Midnight', 'Deep blue-black corporate professional', 1, 0, 'linear-gradient(135deg, #030712 0%, #1e40af 100%)', '[]', 12)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('sunset', 'Sunset', 'Warm gradient orange and pink glow', 1, 0, 'linear-gradient(135deg, #f97316 0%, #ec4899 100%)', '[]', 13)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('forest', 'Forest', 'Deep green woodland with organic feel', 1, 0, 'linear-gradient(135deg, #052e16 0%, #22c55e 100%)', '[]', 14)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('cream', 'Cream', 'Off-white serif elegance for boutiques', 1, 0, 'linear-gradient(135deg, #fefce8 0%, #a16207 100%)', '[]', 15)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('cosmic', 'Cosmic', 'Deep space purple with stellar vibes', 1, 0, 'linear-gradient(135deg, #1e1b4b 0%, #7c3aed 100%)', '[]', 16)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('monochrome', 'Monochrome', 'Pure black and white editorial', 1, 0, 'linear-gradient(135deg, #ffffff 0%, #000000 100%)', '[]', 17)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('candy', 'Candy', 'Playful bubblegum pink and pastel pop', 1, 0, 'linear-gradient(135deg, #fdf2f8 0%, #ec4899 100%)', '[]', 18)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('desert', 'Desert', 'Warm sand tones with terracotta accents', 1, 0, 'linear-gradient(135deg, #fef3c7 0%, #d97706 100%)', '[]', 19)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('mint', 'Mint', 'Fresh green spa aesthetic, calm and clean', 1, 0, 'linear-gradient(135deg, #ecfdf5 0%, #10b981 100%)', '[]', 20)",
  // Pro themes — Wave 3 (20 additional)
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('velvet-noir', 'Velvet Noir', 'Luxury dark burgundy with theatrical drama', 0, 299, 'linear-gradient(135deg, #1a0510 0%, #881337 50%, #ffd700 100%)', '[\"scroll-animations\",\"hover-zoom\"]', 31)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('cyber-punk', 'Cyber Punk', 'Neon cyberpunk with glitch and chromatic aberration', 0, 349, 'linear-gradient(135deg, #0a0014 0%, #ff00ff 50%, #00ffff 100%)', '[\"animated-bg\",\"marquee\",\"scroll-animations\"]', 32)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('botanical', 'Botanical', 'Lush green editorial with leafy elegance', 0, 249, 'linear-gradient(135deg, #064e3b 0%, #10b981 50%, #fef3c7 100%)', '[\"magazine-layout\",\"scroll-animations\"]', 33)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('ocean-deep', 'Ocean Deep', 'Deep sea gradients with bioluminescent accents', 0, 249, 'linear-gradient(135deg, #020617 0%, #0e7490 50%, #06b6d4 100%)', '[\"animated-bg\",\"scroll-animations\"]', 34)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('gold-rush', 'Gold Rush', 'Opulent gold foil with deep black backdrop', 0, 399, 'linear-gradient(135deg, #000000 0%, #ca8a04 50%, #facc15 100%)', '[\"featured-product\",\"hover-zoom\",\"scroll-animations\"]', 35)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('y2k-futurism', 'Y2K Futurism', 'Nostalgic 2000s tech aesthetic with chrome', 0, 299, 'linear-gradient(135deg, #c7d2fe 0%, #818cf8 50%, #c4b5fd 100%)', '[\"glass-cards\",\"animated-bg\"]', 36)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('scandinavian', 'Scandinavian', 'Nordic minimal with hygge warmth', 0, 199, 'linear-gradient(135deg, #fafafa 0%, #737373 100%)', '[\"scroll-animations\"]', 37)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('electric-dreams', 'Electric Dreams', 'Synthwave neon with retro sunset grid', 0, 299, 'linear-gradient(135deg, #2d0052 0%, #ff006e 50%, #ffbe0b 100%)', '[\"animated-bg\",\"marquee\",\"scroll-animations\"]', 38)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('vintage-film', 'Vintage Film', 'Analog aesthetic with grain and faded tones', 0, 249, 'linear-gradient(135deg, #f5e6d3 0%, #b08968 50%, #3a2e1f 100%)', '[\"scroll-animations\",\"drop-caps\"]', 39)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('marble-luxe', 'Marble Luxe', 'Elegant marble textures with gold veining', 0, 399, 'linear-gradient(135deg, #f5f5f4 0%, #e7e5e4 50%, #d4a843 100%)', '[\"featured-product\",\"hover-zoom\",\"magazine-layout\"]', 40)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('holographic', 'Holographic', 'Iridescent holo with shifting rainbow gradients', 0, 349, 'linear-gradient(135deg, #fbbf24 0%, #ec4899 33%, #8b5cf6 66%, #06b6d4 100%)', '[\"animated-bg\",\"glass-cards\",\"scroll-animations\"]', 41)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('safari', 'Safari', 'Earth-tone premium with savanna warmth', 0, 249, 'linear-gradient(135deg, #44403c 0%, #a8a29e 50%, #fbbf24 100%)', '[\"featured-product\",\"hover-zoom\"]', 42)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('cherry-blossom', 'Cherry Blossom', 'Soft Japanese pink with delicate florals', 0, 299, 'linear-gradient(135deg, #fdf2f8 0%, #f9a8d4 50%, #db2777 100%)', '[\"particles\",\"scroll-animations\"]', 43)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('midnight-gold', 'Midnight Gold', 'Dark navy with radiant gold accents', 0, 349, 'linear-gradient(135deg, #020617 0%, #1e3a8a 50%, #facc15 100%)', '[\"featured-product\",\"scroll-animations\",\"hover-zoom\"]', 44)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('terracotta', 'Terracotta', 'Warm clay earth with Mediterranean charm', 0, 199, 'linear-gradient(135deg, #fed7aa 0%, #c2410c 100%)', '[\"scroll-animations\"]', 45)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('arctic', 'Arctic', 'Icy cold minimal with crystalline elegance', 0, 249, 'linear-gradient(135deg, #f0f9ff 0%, #bae6fd 50%, #0369a1 100%)', '[\"glass-cards\",\"scroll-animations\"]', 46)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('mocha', 'Mocha', 'Coffee shop warmth with espresso browns', 0, 199, 'linear-gradient(135deg, #fef3c7 0%, #92400e 100%)', '[\"scroll-animations\",\"drop-caps\"]', 47)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('disco', 'Disco', 'Retro 70s disco with mirror-ball sparkle', 0, 299, 'linear-gradient(135deg, #7c2d12 0%, #c026d3 50%, #fde047 100%)', '[\"particles\",\"animated-bg\",\"marquee\"]', 48)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('cityscape', 'Cityscape', 'Urban skyline noir with neon billboards', 0, 349, 'linear-gradient(135deg, #0f172a 0%, #334155 50%, #f97316 100%)', '[\"marquee\",\"scroll-animations\",\"hover-zoom\"]', 49)",
  "INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('fairytale', 'Fairytale', 'Whimsical purple magic with sparkle accents', 0, 249, 'linear-gradient(135deg, #faf5ff 0%, #c084fc 50%, #581c87 100%)', '[\"particles\",\"animated-bg\",\"scroll-animations\"]', 50)",
  // 0039 — Refund requests
  `CREATE TABLE IF NOT EXISTS refund_requests (id TEXT PRIMARY KEY, order_ref TEXT NOT NULL, buyer_email TEXT NOT NULL, buyer_name TEXT NOT NULL DEFAULT '', reason TEXT NOT NULL DEFAULT '', bank_name TEXT NOT NULL DEFAULT '', account_holder TEXT NOT NULL DEFAULT '', account_number TEXT NOT NULL DEFAULT '', branch_code TEXT NOT NULL DEFAULT '', image_urls TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'pending', admin_notes TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE INDEX IF NOT EXISTS idx_refund_requests_order_ref ON refund_requests(order_ref)`,
  `CREATE INDEX IF NOT EXISTS idx_refund_requests_status ON refund_requests(status)`,
  // 0049 — Campaign tracking & goals
  `CREATE TABLE IF NOT EXISTS seller_campaigns (id TEXT PRIMARY KEY, seller_id TEXT NOT NULL, name TEXT NOT NULL, budget_zar REAL DEFAULT 0, platform TEXT DEFAULT 'other', start_date TEXT NOT NULL, end_date TEXT, status TEXT DEFAULT 'active', notes TEXT, created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')))`,
  `CREATE INDEX IF NOT EXISTS idx_campaigns_seller ON seller_campaigns(seller_id)`,
  `CREATE INDEX IF NOT EXISTS idx_campaigns_status ON seller_campaigns(seller_id, status)`,
  `CREATE TABLE IF NOT EXISTS seller_goals (id TEXT PRIMARY KEY, seller_id TEXT NOT NULL, month TEXT NOT NULL, revenue_target_zar REAL DEFAULT 0, orders_target INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')))`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_goals_seller_month ON seller_goals(seller_id, month)`,
  // Composite indexes for common query patterns
  `CREATE INDEX IF NOT EXISTS idx_product_views_template_view ON product_views(template_id, view_name)`,
  `CREATE INDEX IF NOT EXISTS idx_refund_requests_ref_status ON refund_requests(order_ref, status)`,
  `CREATE INDEX IF NOT EXISTS idx_partner_wd_partner_status ON partner_withdrawal_requests(partner_id, status)`,
  `CREATE INDEX IF NOT EXISTS idx_dmp_buyer_template ON design_marketplace_purchases(buyer_id, template_id)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_seller_status ON orders(seller_id, status)`,
  `CREATE INDEX IF NOT EXISTS idx_product_collections_seller ON product_collections(seller_id)`,
  `CREATE INDEX IF NOT EXISTS idx_pci_product ON product_collection_items(product_id)`,
  `CREATE INDEX IF NOT EXISTS idx_pci_collection ON product_collection_items(collection_id)`,
  `CREATE INDEX IF NOT EXISTS idx_daily_claims_seller ON competition_daily_claims(competition_id, seller_id)`,
  `CREATE INDEX IF NOT EXISTS idx_blog_posts_seller ON blog_posts(seller_id, status)`,
  `CREATE INDEX IF NOT EXISTS idx_email_subs_seller ON email_subscribers(seller_id)`,
  `CREATE INDEX IF NOT EXISTS idx_buyer_referrals_code ON buyer_referrals(discount_code)`,
  `CREATE INDEX IF NOT EXISTS idx_wishlist_buyer ON wishlist_items(buyer_email)`,
  `CREATE INDEX IF NOT EXISTS idx_wishlist_product ON wishlist_items(product_id)`,
  // Default category pricing rules (hybrid model: R15 fixed + 3% commission + 10% seller fee)
  "INSERT OR IGNORE INTO category_pricing_rules (id, category, base_fee_zar, commission_percent, seller_fee_percent) VALUES ('cpr-tshirt', 'tshirt', 15, 3, 10)",
  "INSERT OR IGNORE INTO category_pricing_rules (id, category, base_fee_zar, commission_percent, seller_fee_percent) VALUES ('cpr-hoodie', 'hoodie', 20, 3, 10)",
  "INSERT OR IGNORE INTO category_pricing_rules (id, category, base_fee_zar, commission_percent, seller_fee_percent) VALUES ('cpr-mug', 'mug', 10, 3, 10)",
  "INSERT OR IGNORE INTO category_pricing_rules (id, category, base_fee_zar, commission_percent, seller_fee_percent) VALUES ('cpr-cap', 'cap', 10, 3, 10)",
  "INSERT OR IGNORE INTO category_pricing_rules (id, category, base_fee_zar, commission_percent, seller_fee_percent) VALUES ('cpr-tote', 'tote', 12, 3, 10)",
  // blog_posts / email_subscribers / buyer_referrals / wishlist_items /
  // partner_withdrawal_requests are created in `createStatements` up top
  // so that `indexStatements` and the cents rebuild find them.
  // Affiliate program settings
  "INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('affiliate_commission_flat', '150')",
  "INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('shipping_per_extra_item', '25')",
  "INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('pro_plan_price_monthly', '499')",
];

// Migration version — bump this when adding new statements to force a re-run
// Bumped on every schema-shape change so KV-cached "done" stamps are
// invalidated and the next cold start re-runs the chain. v48 type-changes
// every money column from REAL ZAR to INTEGER cents, multiplying existing
// stored values by 100 during the rebuild.
// Bump this on every change to `alterStatements`, `aiMockupWizardStatements`
// or any other idempotent SQL set below. Both the middleware KV short-circuit
// in index.ts AND the inner version check here key off this value — a bump
// invalidates both stamps on the next request so new statements actually run.
//   v50 — 0063 thumbhash, 0064 preset mockup variants, 0065 og_image_url,
//         0066 garment_generation_{jobs,tiles} + platform_settings seeds
//   v51 — orders.idempotency_key + 0067 reviews (verified_purchase,
//         photo_url, helpful_count, status, review_token, review_request_sent_at)
export const MIGRATION_VERSION = "v51";

/**
 * Type-change money columns on a table from REAL (ZAR) to INTEGER (cents).
 *
 * SQLite can't `ALTER COLUMN TYPE` directly — constraint/type changes need a
 * table rebuild. This helper does it generically:
 *   1. Introspect current columns via PRAGMA table_info.
 *   2. If the named money columns are already INTEGER, do nothing (idempotent).
 *   3. Otherwise build a twin table where each named money column is INTEGER,
 *      all other columns are preserved verbatim.
 *   4. INSERT INTO twin SELECT copying everything, but for the named money
 *      columns doing `CAST(ROUND(col * 100) AS INTEGER)` so the stored value
 *      is cents.
 *   5. DROP old, RENAME new, recreate non-auto indexes.
 *
 * Everything runs in a single D1 batch for atomicity.
 */
/**
 * Pure string transform: given the SQLite-stored `CREATE TABLE <name> (...)`
 * statement, rewrite it so each named money column is INTEGER (was REAL) and
 * any numeric DEFAULT on those columns is re-scaled × 100. The CREATE TABLE
 * clause is renamed to `<name>_new` so the caller can create the twin table
 * alongside the original.
 *
 * Extracted for unit testing — the live rebuild otherwise requires a D1
 * database.
 */
/**
 * Warn loudly if admin-root is still using the well-known seeded passphrase.
 * That passphrase is published in the public repo (migration 0007, README, tests),
 * so leaving it active means anyone on the internet can log in as admin.
 *
 * Exported so tests can exercise this without running the full migration.
 */
export async function checkAdminDefaultPassphrase(db: D1Database): Promise<void> {
  try {
    const adminRoot = await db.prepare(
      "SELECT id, email, passphrase_hash FROM admin_users WHERE id = 'admin-root'"
    ).first() as { id: string; email: string; passphrase_hash: string | null } | null;
    if (adminRoot?.passphrase_hash) {
      const defaultStillActive = await verifyPassword(
        WELL_KNOWN_DEFAULT_ADMIN_PASSPHRASE,
        adminRoot.passphrase_hash,
      );
      if (defaultStillActive) {
        console.error(
          "[SECURITY] admin-root is still using the publicly-known default passphrase. " +
          "Change it NOW via the admin panel, or set ADMIN_INIT_EMAIL + ADMIN_INIT_PASSPHRASE " +
          "and delete the admin-root row so it gets re-seeded."
        );
      }
    }
  } catch (e) {
    console.log("[auto-migrate] admin default check:", (e as Error).message.slice(0, 80));
  }
}

export function transformCreateTableForCents(
  originalSql: string,
  tableName: string,
  moneyColumns: string[],
): string {
  let sql = originalSql;
  for (const col of moneyColumns) {
    // With a DEFAULT <number>: rewrite type + scale default. Captured group
    // (2) preserves whatever sat between REAL and DEFAULT — NOT NULL, UNIQUE,
    // inline CHECK, etc.
    sql = sql.replace(
      new RegExp(
        `(\\b${col}\\s+)REAL(\\b[^,)]*?)\\bDEFAULT\\s+(-?\\d+(?:\\.\\d+)?)`,
        "i",
      ),
      (_m, pre: string, mid: string, val: string) =>
        `${pre}INTEGER${mid}DEFAULT ${Math.round(parseFloat(val) * 100)}`,
    );
    // Plain REAL with no DEFAULT — just change the type.
    sql = sql.replace(
      new RegExp(`(\\b${col}\\s+)REAL\\b`, "i"),
      (_m, pre: string) => `${pre}INTEGER`,
    );
  }
  // Rename the CREATE TABLE target so callers can swap via rename.
  return sql.replace(
    new RegExp(`CREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?(?:"${tableName}"|${tableName})`, "i"),
    `CREATE TABLE "${tableName}_new"`,
  );
}

async function rebuildMoneyColumnsAsCents(
  db: D1Database,
  tableName: string,
  moneyColumns: string[],
): Promise<void> {
  try {
    // Strategy: transform the table's own CREATE statement. This preserves
    // every column-level nuance (UNIQUE, inline CHECK, per-column FOREIGN
    // KEY, DEFAULT expressions, column order) that PRAGMA table_info + a
    // hand-rolled reconstruction would silently drop.
    const tblMaster = await db
      .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?1`)
      .bind(tableName)
      .first<{ sql: string }>();
    if (!tblMaster?.sql) return;
    const originalSql = tblMaster.sql;

    // Skip if already rebuilt — look for any money column still typed REAL.
    const needsRebuild = moneyColumns.some((col) =>
      new RegExp(`\\b${col}\\s+REAL\\b`, "i").test(originalSql),
    );
    if (!needsRebuild) return;

    const newTableSql = transformCreateTableForCents(originalSql, tableName, moneyColumns);

    // Build the INSERT: for each column in the original table, either
    // copy straight across or multiply by 100 and cast to INTEGER for the
    // money columns.
    const info = await db.prepare(`PRAGMA table_info('${tableName}')`).all<{
      cid: number; name: string; type: string; notnull: number;
      dflt_value: string | null; pk: number;
    }>();
    const cols = (info.results || []) as Array<{ name: string; type: string }>;
    const relevantCols = cols.filter((c) => !c.name.endsWith("_cents") || !moneyColumns.some((mc) => c.name === `${mc}_cents`));
    const selectExprs = relevantCols.map((c) =>
      moneyColumns.includes(c.name)
        ? `CAST(ROUND(COALESCE("${c.name}", 0) * 100) AS INTEGER) AS "${c.name}"`
        : `"${c.name}"`,
    ).join(", ");
    const colList = relevantCols.map((c) => `"${c.name}"`).join(", ");

    // Indexes we created with CREATE INDEX — re-run them after the rename.
    // Autoindexes (from UNIQUE or PRIMARY KEY) SQLite regenerates for us.
    const idxRows = await db
      .prepare(`SELECT name, sql FROM sqlite_master WHERE type = 'index' AND tbl_name = '${tableName}' AND sql IS NOT NULL`)
      .all<{ name: string; sql: string }>();
    const indexStmts = ((idxRows.results || []) as Array<{ name: string; sql: string }>)
      .filter((r) => !r.name.startsWith("sqlite_autoindex_"))
      .map((r) => r.sql.replace(/^CREATE INDEX /i, "CREATE INDEX IF NOT EXISTS "));

    const realMoneyCols = moneyColumns.filter((col) =>
      new RegExp(`\\b${col}\\s+REAL\\b`, "i").test(originalSql),
    );
    console.log(`[auto-migrate] Rebuilding ${tableName} with INTEGER cents columns (${realMoneyCols.join(", ")})...`);
    await db.batch([
      db.prepare(newTableSql),
      db.prepare(`INSERT INTO "${tableName}_new" (${colList}) SELECT ${selectExprs} FROM "${tableName}"`),
      db.prepare(`DROP TABLE "${tableName}"`),
      db.prepare(`ALTER TABLE "${tableName}_new" RENAME TO "${tableName}"`),
      ...indexStmts.map((sql) => db.prepare(sql)),
    ]);
    console.log(`[auto-migrate] ${tableName} cents rebuild complete.`);
  } catch (e) {
    console.error(`[auto-migrate] ${tableName} cents rebuild failed (non-fatal):`, (e as Error)?.message || e);
  }
}

/**
 * Rebuild the `sellers` table if its kyc_status CHECK constraint is still the
 * original restrictive form from migration 0018 — `IN ('pending', 'approved',
 * 'rejected')`. The application uses the values `not_started`, `pending`,
 * `in_review`, `verified`, `rejected`, so the constraint is incorrect.
 *
 * This uses SQLite's documented technique for constraint changes: introspect
 * current columns, build a twin table with the fixed CHECK, copy rows, drop
 * old, rename twin. Steps run inside a single D1 batch so the whole thing
 * either commits or rolls back — a mid-migration crash won't corrupt data.
 *
 * Idempotent: skips when the stored CREATE TABLE no longer contains the old
 * CHECK. Safe to run on every cold start.
 */
async function rebuildSellersKycCheckIfNeeded(db: D1Database): Promise<void> {
  try {
    const master = await db
      .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'sellers'")
      .first<{ sql: string }>();
    if (!master?.sql) return;
    // Old CHECK signature. We use a loose substring match so whitespace
    // variations (single vs double quotes, extra spaces) don't fool us.
    const hasOldCheck = /kyc_status\s+IN\s*\(\s*['"]pending['"]\s*,\s*['"]approved['"]\s*,\s*['"]rejected['"]\s*\)/i.test(master.sql);
    if (!hasOldCheck) return;

    // Introspect columns via PRAGMA table_info — this gives us name, type,
    // notnull, default, and primary-key flag for every column, so we can
    // reconstruct the full CREATE TABLE without hardcoding 35+ fields.
    const info = await db.prepare("PRAGMA table_info('sellers')").all<{
      cid: number;
      name: string;
      type: string;
      notnull: number;
      dflt_value: string | null;
      pk: number;
    }>();
    const cols = (info.results || []) as Array<{
      name: string;
      type: string;
      notnull: number;
      dflt_value: string | null;
      pk: number;
    }>;
    if (cols.length === 0) return;

    // Build each column definition, preserving types + defaults. For the
    // kyc_status column specifically, attach the fixed CHECK.
    const colDefs = cols.map((c) => {
      const parts = [`"${c.name}"`, c.type || "TEXT"];
      if (c.pk) parts.push("PRIMARY KEY");
      if (c.notnull) parts.push("NOT NULL");
      if (c.dflt_value !== null && c.dflt_value !== undefined) {
        parts.push(`DEFAULT ${c.dflt_value}`);
      }
      if (c.name === "kyc_status") {
        parts.push("CHECK(kyc_status IN ('not_started', 'pending', 'in_review', 'verified', 'rejected'))");
      }
      return parts.join(" ");
    }).join(", ");

    // Preserve indexes so queries stay fast after the rename.
    const idxRows = await db
      .prepare("SELECT name, sql FROM sqlite_master WHERE type = 'index' AND tbl_name = 'sellers' AND sql IS NOT NULL")
      .all<{ name: string; sql: string }>();
    const indexStmts = ((idxRows.results || []) as Array<{ name: string; sql: string }>)
      // Skip auto indexes that SQLite regenerates (names starting with sqlite_autoindex_)
      .filter((r) => !r.name.startsWith("sqlite_autoindex_"))
      .map((r) => r.sql);

    const colList = cols.map((c) => `"${c.name}"`).join(", ");

    console.log("[auto-migrate] Rebuilding sellers table with corrected kyc_status CHECK...");
    await db.batch([
      db.prepare(`CREATE TABLE sellers_new (${colDefs})`),
      // Normalise any legacy 'approved' values BEFORE the insert so the copy
      // satisfies the new CHECK. Ditto for nullable leftovers.
      db.prepare("UPDATE sellers SET kyc_status = 'verified' WHERE kyc_status = 'approved'"),
      db.prepare("UPDATE sellers SET kyc_status = 'not_started' WHERE kyc_status IS NULL"),
      db.prepare(`INSERT INTO sellers_new (${colList}) SELECT ${colList} FROM sellers`),
      db.prepare("DROP TABLE sellers"),
      db.prepare("ALTER TABLE sellers_new RENAME TO sellers"),
      // Recreate non-auto indexes (CREATE INDEX IF NOT EXISTS keeps the
      // statements idempotent if a future run lands here unexpectedly).
      ...indexStmts.map((sql) => db.prepare(sql.replace(/^CREATE INDEX /i, "CREATE INDEX IF NOT EXISTS "))),
    ]);
    console.log("[auto-migrate] sellers rebuild complete.");
  } catch (e) {
    // Do NOT throw — a failing rebuild shouldn't block every request. Log
    // loudly so operators notice, and fall through. The app works with the
    // old CHECK because SQLite tolerates the writes in practice.
    console.error("[auto-migrate] sellers kyc_status rebuild failed (non-fatal):", (e as Error)?.message || e);
  }
}

export async function runAutoMigrations(db: D1Database, env?: Record<string, string>, kv?: KVNamespace): Promise<void> {
  // Fast path: check KV for migration version to skip on subsequent cold starts.
  // This avoids running 80+ SQL statements (each ~5-20ms) on every worker init.
  if (kv) {
    try {
      const done = await kv.get("auto-migrate-version");
      if (done === MIGRATION_VERSION) {
        console.log("[auto-migrate] Already at", MIGRATION_VERSION, "— skipping.");
        return;
      }
    } catch { /* KV miss — run migrations */ }
  }

  // Run all SQL statements using D1 batch API for dramatically faster execution.
  // D1 batch sends all statements in a single round-trip instead of 80+ sequential calls.
  const allStatements = [
    ...createStatements,
    ...alterStatements,
    ...indexStatements,
    ...seedInserts,
    ...aiMockupWizardStatements,
    ...aiMockupWizardSettingsSeeds,
  ];
  try {
    await db.batch(allStatements.map((sql) => db.prepare(sql)));
  } catch {
    // Batch may fail on ALTER TABLE "duplicate column" — fall back to one-by-one
    for (const sql of allStatements) {
      try { await db.prepare(sql).run(); } catch (e) {
        const msg = (e as Error).message;
        if (!msg.includes("duplicate column") && !msg.includes("already exists")) {
          console.log("[auto-migrate]", msg.slice(0, 80));
        }
      }
    }
  }

  // Schema-constraint hygiene: rebuild sellers if its kyc_status CHECK is
  // still the original restrictive form. This runs AFTER the idempotent
  // CREATE/ALTER/seed pass so fresh-install databases that already have the
  // correct CHECK skip it instantly.
  await rebuildSellersKycCheckIfNeeded(db);

  // Wholesale money → INTEGER cents. Each call type-changes REAL money
  // columns on its table to INTEGER, multiplying existing values by 100
  // during the copy. Each is idempotent — a table already in cents skips
  // instantly. Application code is updated to treat every money value as
  // integer cents end-to-end; conversions happen only at external
  // boundaries (user input, API response, Ozow decimal strings, emails).
  await rebuildMoneyColumnsAsCents(db, "seller_balances", ["available_amount", "pending_amount", "lifetime_earned"]);
  await rebuildMoneyColumnsAsCents(db, "ledger_entries", ["amount", "balance_after"]);
  await rebuildMoneyColumnsAsCents(db, "withdrawal_requests", ["amount"]);
  await rebuildMoneyColumnsAsCents(db, "payments", ["amount"]);
  await rebuildMoneyColumnsAsCents(db, "refunds", ["amount"]);
  await rebuildMoneyColumnsAsCents(db, "orders", [
    "unit_price", "subtotal", "platform_fee", "seller_amount",
    "shipping_amount", "vat_amount", "partner_price_at_order",
    "actual_shipping_cost", "shipping_markup",
  ]);
  await rebuildMoneyColumnsAsCents(db, "partner_orders", ["partner_price", "shipping_amount"]);
  await rebuildMoneyColumnsAsCents(db, "seller_subscriptions", ["amount_zar"]);
  await rebuildMoneyColumnsAsCents(db, "partner_subscriptions", ["amount_zar"]);
  await rebuildMoneyColumnsAsCents(db, "products", ["base_price", "markup"]);
  await rebuildMoneyColumnsAsCents(db, "theme_catalog", ["price_zar"]);
  await rebuildMoneyColumnsAsCents(db, "competitions", ["prize_1st", "prize_2nd", "prize_3rd"]);
  await rebuildMoneyColumnsAsCents(db, "referral_events", ["sale_amount", "commission_amount"]);
  await rebuildMoneyColumnsAsCents(db, "product_templates", ["price_zar"]);
  await rebuildMoneyColumnsAsCents(db, "partner_templates", ["partner_price_zar", "shipping_price_zar"]);
  await rebuildMoneyColumnsAsCents(db, "partner_payments", ["amount"]);
  await rebuildMoneyColumnsAsCents(db, "partner_withdrawal_requests", ["amount"]);
  await rebuildMoneyColumnsAsCents(db, "refund_requests", ["amount"]);
  await rebuildMoneyColumnsAsCents(db, "campaigns", ["budget_zar", "revenue_target_zar"]);
  await rebuildMoneyColumnsAsCents(db, "partner_shipping_rates", ["price_adjustment_zar"]);
  await rebuildMoneyColumnsAsCents(db, "category_pricing_rules", ["base_fee_zar"]);
  await rebuildMoneyColumnsAsCents(db, "partner_product_prices", ["price_zar"]);

  // Hash any remaining plaintext passphrases (legacy migration safety)
  try {
    const admins = await db.prepare("SELECT id, passphrase FROM admin_users WHERE passphrase != '' AND passphrase IS NOT NULL AND (passphrase_hash IS NULL OR passphrase_hash = '')").all();
    for (const admin of (admins.results || []) as Record<string, unknown>[]) {
      const hashed = await hashPassword(String(admin.passphrase));
      await db.prepare("UPDATE admin_users SET passphrase_hash = ?1, passphrase = '' WHERE id = ?2").bind(hashed, String(admin.id)).run();
    }
  } catch (e) {
    console.log("[auto-migrate] admin hash:", (e as Error).message.slice(0, 80));
  }

  // Seed primary admin user ONLY when explicit env vars are provided — never use fallback credentials
  try {
    const adminEmail = env?.ADMIN_INIT_EMAIL;
    const adminPass = env?.ADMIN_INIT_PASSPHRASE;
    if (!adminEmail || !adminPass) {
      console.warn("[auto-migrate] ADMIN_INIT_EMAIL / ADMIN_INIT_PASSPHRASE not set — skipping admin bootstrap");
    } else {
      const hashed = await hashPassword(adminPass);
      // Insert once; DO NOTHING if admin-root already exists (never overwrite a manually-changed password)
      await db.prepare(
        `INSERT INTO admin_users (id, email, passphrase, passphrase_hash, name)
         VALUES ('admin-root', ?1, '', ?2, 'Admin')
         ON CONFLICT(id) DO NOTHING`
      ).bind(adminEmail, hashed).run();
      console.log("[auto-migrate] admin user seeded:", adminEmail);
    }
  } catch (e) {
    console.log("[auto-migrate] admin seed:", (e as Error).message.slice(0, 80));
  }

  await checkAdminDefaultPassphrase(db);

  // Mark migration version in KV so subsequent cold starts skip the 80+ SQL statements
  if (kv) {
    try {
      await kv.put("auto-migrate-version", MIGRATION_VERSION, { expirationTtl: 86400 * 30 }); // 30 days
    } catch { /* non-critical */ }
  }
}
