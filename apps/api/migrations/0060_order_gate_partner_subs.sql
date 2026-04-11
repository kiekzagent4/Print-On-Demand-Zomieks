-- 0060: Order-gate payment flow, partner subscriptions, refund protection
-- Partners must subscribe (R999/month) to receive orders.
-- Orders wait 3 days for Ozow fund clearance before partners can print.
-- Refund windows protect platform from scams.

-- Partner subscriptions (mirrors seller_subscriptions pattern)
CREATE TABLE IF NOT EXISTS partner_subscriptions (
  partner_id TEXT PRIMARY KEY REFERENCES printing_partners(id) ON DELETE CASCADE,
  plan_code TEXT NOT NULL DEFAULT 'trial',
  status TEXT NOT NULL DEFAULT 'active',
  billing_cycle TEXT NOT NULL DEFAULT 'monthly',
  amount_zar REAL NOT NULL DEFAULT 999,
  current_period_end TEXT,
  trial_ends_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Buyer refund history (anti-scam tracking)
CREATE TABLE IF NOT EXISTS buyer_refund_history (
  id TEXT PRIMARY KEY,
  buyer_email TEXT NOT NULL,
  order_id TEXT NOT NULL,
  reason TEXT,
  amount REAL NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_buyer_refund_email ON buyer_refund_history(buyer_email, created_at);

-- Order-gate: track when Ozow funds actually clear
ALTER TABLE orders ADD COLUMN funds_cleared_at TEXT DEFAULT NULL;
ALTER TABLE orders ADD COLUMN refund_eligible_until TEXT DEFAULT NULL;
ALTER TABLE orders ADD COLUMN delivery_confirmed_at TEXT DEFAULT NULL;

-- Partner order payout tracking
ALTER TABLE partner_orders ADD COLUMN payout_status TEXT DEFAULT 'pending';
ALTER TABLE partner_orders ADD COLUMN payout_at TEXT DEFAULT NULL;
