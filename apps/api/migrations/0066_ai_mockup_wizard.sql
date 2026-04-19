-- 0066_ai_mockup_wizard — Admin-only AI garment-template generation.
--
-- Two tables:
--
--   garment_generation_jobs   — one row per wizard run. Tracks overall
--                                 progress, total cost, and the job's
--                                 config so we can reproduce or resume.
--
--   garment_generation_tiles  — one row per (colour × view) the admin asked
--                                 for. Each tile either ends up with an
--                                 image_url on R2 or a terminal failure.
--                                 Retries insert a NEW tile whose retry_of
--                                 references the original so the full audit
--                                 trail stays intact.
--
-- Not a replacement for template_mockups — accepted tiles get COPIED into
-- template_mockups at publish time. The wizard tables stay as an audit log
-- so we can redo derivations or re-evaluate a batch without re-running AI.
--
-- Admin-only; no seller FK. `created_by` references admin_users.id.

CREATE TABLE IF NOT EXISTS garment_generation_jobs (
  id TEXT PRIMARY KEY,
  template_id TEXT NOT NULL,
  created_by TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',   -- pending | running | completed | failed | cancelled
  config_json TEXT NOT NULL,                -- garment type, fabric, colours[], views[], reference URLs, notes
  total_tiles INTEGER NOT NULL DEFAULT 0,
  completed_tiles INTEGER NOT NULL DEFAULT 0,
  failed_tiles INTEGER NOT NULL DEFAULT 0,
  total_cost_usd REAL NOT NULL DEFAULT 0,
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT,
  FOREIGN KEY (template_id) REFERENCES product_templates(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES admin_users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS garment_generation_tiles (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  color_hex TEXT NOT NULL,                  -- "#RRGGBB"
  view TEXT NOT NULL,                       -- front | back | flatlay | sleeve | detail | model
  provider TEXT NOT NULL DEFAULT 'openai-gpt-image-1',
  prompt TEXT NOT NULL,                     -- full prompt sent to the provider
  image_url TEXT,                           -- R2 URL once the call succeeded
  status TEXT NOT NULL DEFAULT 'pending',   -- pending | running | completed | failed | accepted | rejected
  cost_usd REAL NOT NULL DEFAULT 0,
  error_message TEXT,
  retry_of TEXT,                            -- self-FK: if this tile regenerates an earlier one, that tile's id
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT,
  FOREIGN KEY (job_id) REFERENCES garment_generation_jobs(id) ON DELETE CASCADE,
  FOREIGN KEY (retry_of) REFERENCES garment_generation_tiles(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_ggj_template ON garment_generation_jobs (template_id);
CREATE INDEX IF NOT EXISTS idx_ggj_status ON garment_generation_jobs (status);
CREATE INDEX IF NOT EXISTS idx_ggj_created_at ON garment_generation_jobs (created_at);
CREATE INDEX IF NOT EXISTS idx_ggt_job ON garment_generation_tiles (job_id);
CREATE INDEX IF NOT EXISTS idx_ggt_status ON garment_generation_tiles (status);

-- Platform-settings seeds (key-value; idempotent).
-- Daily spend cap (USD) — enforced by POST /admin/ai-mockups/jobs.
-- Per-image cost — reported back to wizard + used to validate caps before
-- each call. Re-tunable without code changes if OpenAI pricing shifts.
INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('ai_mockup_daily_cap_usd', '20');
INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('openai_image_cost_usd', '0.19');
