-- 0021: Add back-view design storage and pre-rendered mockup URLs for products.
-- mockup_image_url_front / mockup_image_url_back: HD preview images (no safezone)
-- design_image_url_back: print-area export for the back view
-- design_json_back: canvas JSON for back-view editing

ALTER TABLE products ADD COLUMN design_json_back TEXT DEFAULT NULL;
ALTER TABLE products ADD COLUMN design_image_url_back TEXT DEFAULT NULL;
ALTER TABLE products ADD COLUMN mockup_image_url_front TEXT DEFAULT NULL;
ALTER TABLE products ADD COLUMN mockup_image_url_back TEXT DEFAULT NULL;
