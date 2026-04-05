-- 0057: Fix bundle_assets uniqueness for nullable color_id
--
-- Problem: The old UNIQUE(template_id, view_name, asset_type, color_id) constraint
-- allowed duplicate base assets because SQLite treats NULL != NULL in UNIQUE.
--
-- Solution: Rebuild bundle_assets with variant_scope column and proper unique index.
-- SQLite does not support ALTER TABLE DROP CONSTRAINT, so we use the safe
-- rename-create-copy-drop pattern.

-- Step 1: Rename old table
ALTER TABLE bundle_assets RENAME TO _bundle_assets_old;

-- Step 2: Create new table with correct schema
CREATE TABLE bundle_assets (
  id TEXT PRIMARY KEY,
  template_id TEXT NOT NULL,
  surface_id TEXT,
  view_name TEXT NOT NULL DEFAULT 'front',
  asset_type TEXT NOT NULL,
  variant_scope TEXT NOT NULL DEFAULT 'base',
  color_id TEXT,
  color_hex TEXT,
  r2_key TEXT NOT NULL,
  public_url TEXT,
  mime_type TEXT NOT NULL DEFAULT 'image/png',
  width INTEGER,
  height INTEGER,
  file_size INTEGER,
  bundle_version INTEGER NOT NULL DEFAULT 0,
  generation_job_id TEXT,
  metadata_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (template_id) REFERENCES product_templates(id) ON DELETE CASCADE
);

-- Step 3: Copy data, deriving variant_scope from color_id
INSERT INTO bundle_assets (id, template_id, surface_id, view_name, asset_type, variant_scope, color_id, color_hex, r2_key, public_url, mime_type, width, height, file_size, bundle_version, metadata_json, created_at)
SELECT id, template_id, surface_id, view_name, asset_type,
  CASE WHEN color_id IS NOT NULL AND color_id != '' THEN 'color:' || color_id ELSE 'base' END,
  color_id, color_hex, r2_key, public_url, mime_type, width, height, file_size, bundle_version, metadata_json, created_at
FROM _bundle_assets_old;

-- Step 4: Drop old table
DROP TABLE _bundle_assets_old;

-- Step 5: Create deterministic unique index
CREATE UNIQUE INDEX idx_bundle_assets_unique ON bundle_assets(template_id, view_name, asset_type, variant_scope);

-- Step 6: Recreate other indexes
CREATE INDEX IF NOT EXISTS idx_bundle_assets_template ON bundle_assets(template_id, view_name);
CREATE INDEX IF NOT EXISTS idx_bundle_assets_surface ON bundle_assets(surface_id);

-- Step 7: Add bundle_generation_jobs table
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
