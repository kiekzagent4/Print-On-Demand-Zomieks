-- Add sandbox mode to sellers for demo purposes
ALTER TABLE sellers ADD COLUMN is_sandbox BOOLEAN DEFAULT FALSE;

-- Sandbox analytics overrides — admin can set any value for demo
CREATE TABLE IF NOT EXISTS sandbox_overrides (
  seller_id TEXT PRIMARY KEY,
  analytics_json TEXT NOT NULL DEFAULT '{}',
  finances_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE
);

-- Partner test accounts are created via POST /admin/partners endpoint
-- (password hashing requires Web Crypto API, not available in SQL migrations)
