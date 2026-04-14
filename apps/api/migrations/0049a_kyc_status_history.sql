-- Fix KYC status values and add audit history table
-- The sellers.kyc_status column had a CHECK constraint allowing only
-- 'pending','approved','rejected' but the codebase uses 'verified' not 'approved'.
-- D1 SQLite doesn't strictly enforce CHECK in all cases, but we normalize the data.

-- Normalize any 'approved' values to 'verified' for consistency
UPDATE sellers SET kyc_status = 'verified' WHERE kyc_status = 'approved';

-- Set sellers with no KYC activity to 'not_started'
UPDATE sellers SET kyc_status = 'not_started'
WHERE kyc_status = 'pending'
  AND id NOT IN (SELECT seller_id FROM kyc_profiles);

-- KYC status history for audit trail
CREATE TABLE IF NOT EXISTS kyc_status_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  seller_id TEXT NOT NULL,
  old_status TEXT,
  new_status TEXT NOT NULL,
  changed_by TEXT,
  change_type TEXT NOT NULL DEFAULT 'status_change',
  rejection_reason TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_kyc_history_seller ON kyc_status_history(seller_id);
