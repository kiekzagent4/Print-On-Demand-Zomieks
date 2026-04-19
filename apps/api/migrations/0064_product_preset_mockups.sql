-- 0064_product_preset_mockups — Store right-sized preset variants of the
-- front mockup so buyers don't download a 3000×3600 PNG for a 280px
-- storefront tile or 800px PDP hero.
--
-- Produced client-side during publish by feeding the existing
-- exportRealisticMockup output through `renderPreset` for:
--   storefront_card: 400×400 webp, cover crop, ~0.9 quality
--   pdp_main:        800×960 webp, contain crop, ~0.95 quality
--
-- Both are optional. Storefront + PDP consumers fall back to
-- mockup_image_url_front when the preset URL is null (legacy products
-- or products published before this column landed).
--
-- Only front for now — back views are rarely the buyer's first exposure
-- and a follow-up migration can add _back columns once back presets land.

ALTER TABLE products ADD COLUMN mockup_card_url_front TEXT DEFAULT NULL;
ALTER TABLE products ADD COLUMN mockup_hero_url_front TEXT DEFAULT NULL;
