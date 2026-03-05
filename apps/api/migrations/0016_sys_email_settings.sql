-- Settings for system parameters like SMTP, etc.
CREATE TABLE IF NOT EXISTS sys_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Storefront or system-wide settings
INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('smtp_host', 'smtp.secureserver.net');
INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('smtp_port', '465');
INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('smtp_user', 'info@zomieks.com');
INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('smtp_pass', '');

-- Sellers table password reset fields
ALTER TABLE sellers ADD COLUMN reset_token TEXT DEFAULT NULL;
ALTER TABLE sellers ADD COLUMN reset_token_expires DATETIME DEFAULT NULL;
ALTER TABLE sellers ADD COLUMN is_email_verified BOOLEAN DEFAULT FALSE;
ALTER TABLE sellers ADD COLUMN email_verification_token TEXT DEFAULT NULL;
