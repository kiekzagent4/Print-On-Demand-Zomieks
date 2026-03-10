-- Competitions system for gamified engagement
CREATE TABLE IF NOT EXISTS competitions (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  title TEXT NOT NULL,
  description TEXT,
  prize_1st REAL NOT NULL,
  prize_2nd REAL DEFAULT 0,
  prize_3rd REAL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'ZAR',
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  winner_1st_id TEXT,
  winner_2nd_id TEXT,
  winner_3rd_id TEXT,
  winner_1st_quote TEXT,
  winner_2nd_quote TEXT,
  winner_3rd_quote TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS competition_entries (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  competition_id TEXT NOT NULL,
  seller_id TEXT NOT NULL,
  task_signup INTEGER NOT NULL DEFAULT 1,
  task_design INTEGER NOT NULL DEFAULT 0,
  task_website INTEGER NOT NULL DEFAULT 0,
  task_share_store INTEGER NOT NULL DEFAULT 0,
  task_referrals INTEGER NOT NULL DEFAULT 0,
  task_list_product INTEGER NOT NULL DEFAULT 0,
  bonus_social_share INTEGER NOT NULL DEFAULT 0,
  bonus_sale INTEGER NOT NULL DEFAULT 0,
  bonus_kyc INTEGER NOT NULL DEFAULT 0,
  total_referrals INTEGER NOT NULL DEFAULT 0,
  is_qualified INTEGER NOT NULL DEFAULT 0,
  entered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(competition_id, seller_id),
  FOREIGN KEY (competition_id) REFERENCES competitions(id) ON DELETE CASCADE,
  FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_comp_entries_comp ON competition_entries(competition_id);
CREATE INDEX IF NOT EXISTS idx_comp_entries_seller ON competition_entries(seller_id);
CREATE INDEX IF NOT EXISTS idx_competitions_status ON competitions(status);
