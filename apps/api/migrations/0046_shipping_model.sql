-- Split shipping into actual cost + markup for profit tracking
-- Partner receives actual shipping cost; platform keeps markup as profit

ALTER TABLE orders ADD COLUMN actual_shipping_cost REAL NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN shipping_markup REAL NOT NULL DEFAULT 0;

-- Add shipping amount to partner_orders so partner gets reimbursed for shipping
ALTER TABLE partner_orders ADD COLUMN shipping_amount REAL NOT NULL DEFAULT 0;

-- Platform settings for shipping cost breakdown
INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('actual_shipping_cost_zar', '65');
INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('shipping_markup_zar', '35');

-- Ozow dual key storage: test keys + live keys
INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('ozow_test_site_code', 'TSTSTE0001');
INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('ozow_test_private_key', 'REDACTED_OZOW_SANDBOX_PRIVATE_KEY');
INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('ozow_test_api_key', 'REDACTED_OZOW_SANDBOX_API_KEY');
INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('ozow_live_site_code', '');
INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('ozow_live_private_key', '');
INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('ozow_live_api_key', '');
