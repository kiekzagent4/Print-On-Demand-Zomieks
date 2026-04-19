-- 0065_product_og_image — Dedicated 1200×630 social-share image per product
-- (plan #8). Generated client-side via websiteQuality.generateOgImage from
-- the front mockup + product name on a branded background, then uploaded
-- to R2 alongside the other product assets.
--
-- Meta <og:image>, Twitter card, WhatsApp preview, and JSON-LD product
-- schema all read this URL when present, falling back to the full mockup
-- (or the hero variant added by 0064) for products published earlier.
--
-- Null allowed — the SEO path gracefully degrades when the column is unset.

ALTER TABLE products ADD COLUMN og_image_url TEXT DEFAULT NULL;
