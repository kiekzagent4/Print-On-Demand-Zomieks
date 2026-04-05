-- 0057: Fix bundle_assets uniqueness for nullable color_id
-- SQLite NULL != NULL in UNIQUE constraints, so base assets (no color)
-- could create duplicates. Fix: add variant_scope column with NOT NULL
-- default 'base', and use it in the unique constraint instead of color_id.

-- Step 1: Add variant_scope column
ALTER TABLE bundle_assets ADD COLUMN variant_scope TEXT NOT NULL DEFAULT 'base';

-- Step 2: Populate variant_scope from existing data
UPDATE bundle_assets SET variant_scope = 'color:' || color_id WHERE color_id IS NOT NULL AND color_id != '';

-- Step 3: Drop old unique index and create new deterministic one
DROP INDEX IF EXISTS sqlite_autoindex_bundle_assets_1;
CREATE UNIQUE INDEX IF NOT EXISTS idx_bundle_assets_unique ON bundle_assets(template_id, view_name, asset_type, variant_scope);

-- Step 4: Add generation_job_id column for linking to generation pipeline
ALTER TABLE bundle_assets ADD COLUMN generation_job_id TEXT;

-- Step 5: Add bundle_generation_jobs table for tracking auto-derivation
CREATE TABLE IF NOT EXISTS bundle_generation_jobs (
  id TEXT PRIMARY KEY,
  template_id TEXT NOT NULL,
  view_name TEXT NOT NULL DEFAULT 'front',
  source_r2_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','completed','failed','cancelled')),
  progress INTEGER NOT NULL DEFAULT 0,
  derived_assets_json TEXT,
  error_message TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT,
  FOREIGN KEY (template_id) REFERENCES product_templates(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_bundle_gen_jobs_template ON bundle_generation_jobs(template_id, status);
