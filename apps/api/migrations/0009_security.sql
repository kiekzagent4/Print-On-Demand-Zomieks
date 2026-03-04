-- Migration 0009: Security hardening
-- Adds password_hash to sellers, passphrase_hash to admin_users, rate_limit_log table

ALTER TABLE sellers ADD COLUMN password_hash TEXT;
ALTER TABLE admin_users ADD COLUMN passphrase_hash TEXT;

-- Rate limit tracking
CREATE TABLE IF NOT EXISTS rate_limit_log (
  key        TEXT NOT NULL,
  ts         INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rate_limit ON rate_limit_log(key, ts);
