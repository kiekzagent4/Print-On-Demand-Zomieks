-- ============================================================================
-- 0056: POD Mockup Bundle System
-- Adds versioned product templates, structured mockup bundles with technical
-- layers, seller design surfaces, and immutable order snapshots.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Extend product_templates with versioning + canvas metadata
-- ---------------------------------------------------------------------------
ALTER TABLE product_templates ADD COLUMN current_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE product_templates ADD COLUMN published_at TEXT;
ALTER TABLE product_templates ADD COLUMN category TEXT NOT NULL DEFAULT 'tshirt';
ALTER TABLE product_templates ADD COLUMN slug TEXT;
ALTER TABLE product_templates ADD COLUMN status TEXT NOT NULL DEFAULT 'draft';
ALTER TABLE product_templates ADD COLUMN canvas_width INTEGER NOT NULL DEFAULT 500;
ALTER TABLE product_templates ADD COLUMN canvas_height INTEGER NOT NULL DEFAULT 600;

-- ---------------------------------------------------------------------------
-- 2. Template versions — immutable snapshots created on publish
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS template_versions (
  id TEXT PRIMARY KEY,
  template_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('published','archived')),
  snapshot_json TEXT NOT NULL,
  notes TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  published_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (template_id) REFERENCES product_templates(id) ON DELETE CASCADE,
  UNIQUE(template_id, version)
);

-- ---------------------------------------------------------------------------
-- 3. Product surfaces — defines printable areas per template version
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS product_surfaces (
  id TEXT PRIMARY KEY,
  template_id TEXT NOT NULL,
  template_version_id TEXT,
  surface_key TEXT NOT NULL CHECK(surface_key IN ('front','back','left_sleeve','right_sleeve','hood','pocket')),
  display_name TEXT NOT NULL DEFAULT '',
  canvas_width INTEGER NOT NULL DEFAULT 500,
  canvas_height INTEGER NOT NULL DEFAULT 600,
  garment_bounds_json TEXT,
  print_area_json TEXT,
  safezone_json TEXT,
  anchor_json TEXT,
  export_config_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (template_id) REFERENCES product_templates(id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------------------
-- 4. Bundle assets — technical layer files per surface per color
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bundle_assets (
  id TEXT PRIMARY KEY,
  template_id TEXT NOT NULL,
  surface_id TEXT,
  view_name TEXT NOT NULL DEFAULT 'front',
  asset_type TEXT NOT NULL CHECK(asset_type IN ('source','alpha_mask','print_mask','shadow','highlight','displacement','metadata_json','preview')),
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

-- ---------------------------------------------------------------------------
-- 5. Seller designs — links seller work to a specific template version
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS seller_designs (
  id TEXT PRIMARY KEY,
  seller_id TEXT NOT NULL,
  product_id TEXT,
  template_id TEXT,
  template_version_id TEXT,
  design_json TEXT,
  preview_front_url TEXT,
  preview_back_url TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','archived')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE,
  FOREIGN KEY (template_id) REFERENCES product_templates(id)
);

-- ---------------------------------------------------------------------------
-- 6. Seller design surfaces — per-surface design state
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS seller_design_surfaces (
  id TEXT PRIMARY KEY,
  seller_design_id TEXT NOT NULL,
  surface_id TEXT,
  surface_key TEXT NOT NULL DEFAULT 'front',
  design_surface_json TEXT,
  export_snapshot_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (seller_design_id) REFERENCES seller_designs(id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------------------
-- 7. Order template snapshots — immutable order-time records
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS order_template_snapshots (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE,
  seller_design_id TEXT,
  template_id TEXT,
  template_version_id TEXT,
  variant_color TEXT,
  variant_size TEXT,
  surface_snapshot_json TEXT,
  geometry_snapshot_json TEXT,
  asset_refs_json TEXT,
  preview_refs_json TEXT,
  print_file_front_r2_key TEXT,
  print_file_back_r2_key TEXT,
  print_export_zip_url TEXT,
  export_status TEXT NOT NULL DEFAULT 'pending' CHECK(export_status IN ('pending','processing','completed','failed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------------------
-- 8. Indexes
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_template_versions_template ON template_versions(template_id, version);
CREATE INDEX IF NOT EXISTS idx_product_surfaces_template ON product_surfaces(template_id);
CREATE INDEX IF NOT EXISTS idx_bundle_assets_template ON bundle_assets(template_id, view_name);
CREATE INDEX IF NOT EXISTS idx_bundle_assets_surface ON bundle_assets(surface_id);
CREATE INDEX IF NOT EXISTS idx_seller_designs_seller ON seller_designs(seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_seller_designs_template ON seller_designs(template_id);
CREATE INDEX IF NOT EXISTS idx_seller_design_surfaces_design ON seller_design_surfaces(seller_design_id);
CREATE INDEX IF NOT EXISTS idx_order_snapshots_order ON order_template_snapshots(order_id);
CREATE INDEX IF NOT EXISTS idx_order_snapshots_version ON order_template_snapshots(template_version_id);
