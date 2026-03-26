-- Campaign tracking for Pro sellers
-- Tracks ad campaigns with budget, platform, date range
-- ROI calculated by comparing analytics data within campaign period

CREATE TABLE IF NOT EXISTS seller_campaigns (
  id TEXT PRIMARY KEY,
  seller_id TEXT NOT NULL,
  name TEXT NOT NULL,
  budget_zar REAL DEFAULT 0,
  platform TEXT DEFAULT 'other',
  start_date TEXT NOT NULL,
  end_date TEXT,
  status TEXT DEFAULT 'active',
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_campaigns_seller ON seller_campaigns(seller_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_status ON seller_campaigns(seller_id, status);

-- Seller monthly goals for goal tracker
CREATE TABLE IF NOT EXISTS seller_goals (
  id TEXT PRIMARY KEY,
  seller_id TEXT NOT NULL,
  month TEXT NOT NULL,
  revenue_target_zar REAL DEFAULT 0,
  orders_target INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_goals_seller_month ON seller_goals(seller_id, month);
