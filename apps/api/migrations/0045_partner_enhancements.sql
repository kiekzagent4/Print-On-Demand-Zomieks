-- Partner withdrawal request system
CREATE TABLE IF NOT EXISTS partner_withdrawal_requests (
  id TEXT PRIMARY KEY,
  partner_id TEXT NOT NULL REFERENCES printing_partners(id),
  amount REAL NOT NULL CHECK(amount > 0),
  bank_name TEXT,
  account_number_masked TEXT,
  status TEXT NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','approved','paid','rejected')),
  admin_notes TEXT,
  requested_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT,
  paid_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_pwr_partner ON partner_withdrawal_requests(partner_id);
CREATE INDEX idx_pwr_status ON partner_withdrawal_requests(status);

-- Add banking details columns to printing_partners for withdrawal processing
ALTER TABLE printing_partners ADD COLUMN bank_name TEXT;
ALTER TABLE printing_partners ADD COLUMN account_number TEXT;
ALTER TABLE printing_partners ADD COLUMN account_number_masked TEXT;
