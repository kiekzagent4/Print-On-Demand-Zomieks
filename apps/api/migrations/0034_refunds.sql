-- Refunds table: tracks Ozow refunds initiated by admin
-- Linked to orders, goes through the ledger
CREATE TABLE IF NOT EXISTS refunds (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  ozow_refund_id TEXT,
  ozow_transaction_id TEXT NOT NULL,
  amount REAL NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',  -- pending, processing, completed, failed
  notify_url TEXT,
  initiated_by TEXT,                        -- admin seller id
  payload_json TEXT,                        -- raw Ozow response / notification
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_refunds_order_id ON refunds(order_id);
CREATE INDEX IF NOT EXISTS idx_refunds_status ON refunds(status);
CREATE INDEX IF NOT EXISTS idx_refunds_ozow_refund_id ON refunds(ozow_refund_id);

-- Add ozow_transaction_id to orders for refund lookup
ALTER TABLE orders ADD COLUMN ozow_transaction_id TEXT;
