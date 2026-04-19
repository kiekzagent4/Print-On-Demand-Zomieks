-- 0063_product_thumbhash — Store a Thumbhash (base64url, ~20 bytes) per product
-- for instant blur placeholders on storefront tiles and the PDP hero image.
--
-- The hash is computed client-side during publish from the already-rendered
-- front mockup (exportRealisticMockup output), shipped with the product
-- payload, and rendered as a decoded canvas placeholder by OptimizedImage
-- while the real image is still streaming in.
--
-- Null is allowed and expected for products published before this column
-- landed — the frontend falls back to the existing shimmer gradient.

ALTER TABLE products ADD COLUMN thumbhash TEXT DEFAULT NULL;
