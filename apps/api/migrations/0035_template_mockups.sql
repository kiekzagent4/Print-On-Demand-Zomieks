-- Template mockups: per-view × per-color mockup images
CREATE TABLE IF NOT EXISTS template_mockups (
  id         TEXT PRIMARY KEY,
  template_id TEXT NOT NULL REFERENCES product_templates(id) ON DELETE CASCADE,
  view_name  TEXT NOT NULL,          -- e.g. "front", "back"
  color_id   TEXT NOT NULL REFERENCES fabric_palettes(id) ON DELETE CASCADE,
  mockup_url TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_template_mockups_unique
  ON template_mockups(template_id, view_name, color_id);

CREATE INDEX IF NOT EXISTS idx_template_mockups_template
  ON template_mockups(template_id);
