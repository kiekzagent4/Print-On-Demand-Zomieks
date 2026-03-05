-- Phase 2: Dynamic Catalog & Multi-Angle
CREATE TABLE product_templates (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE product_views (
    id TEXT PRIMARY KEY,
    template_id TEXT NOT NULL REFERENCES product_templates(id) ON DELETE CASCADE,
    view_name TEXT NOT NULL, -- 'front', 'back', 'left_sleeve' etc
    mockup_url TEXT NOT NULL,
    safezone_json TEXT, -- JSON holding x, y, width, height for the printable area
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE fabric_palettes (
    id TEXT PRIMARY KEY,
    template_id TEXT NOT NULL REFERENCES product_templates(id) ON DELETE CASCADE,
    color_name TEXT NOT NULL,
    hex_code TEXT,
    texture_url TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
