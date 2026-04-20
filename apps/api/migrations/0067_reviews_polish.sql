-- 0067_reviews_polish — Reviews feature completion (plan1.md M1).
--
-- Schema additions so the half-built reviews feature (from migration 0005)
-- can support verified-purchase badges, admin moderation, photo thumbs,
-- helpful-votes, and magic-link review submission via a signed token.
--
-- `product_reviews`
--   verified_purchase  1 when order_id maps to a paid+delivered order by
--                      this buyer_email. Enables the "verified purchase"
--                      badge on the PDP.
--   photo_url          optional photo attached to the review (R2 upload).
--   helpful_count      thumbs-up tally used to sort reviews by usefulness.
--   status             moderation state — published | hidden | flagged.
--                      The CHECK clause is enforced at table level on
--                      fresh installs; existing tables keep their current
--                      shape and the app validates on insert/update.
--   review_token       HMAC(order_id + buyer_email, secret) — stored so
--                      the magic-link email URL is O(1) to resolve and
--                      unguessable without the server secret.
--
-- `orders`
--   review_request_sent_at  timestamp of when the scheduled worker sent
--                            the "leave a review" email (M4). Null means
--                            the order is eligible to be emailed.
--
-- Null-tolerant: every new column is additive with a safe default, so
-- existing rows don't need to be backfilled. Indexes use partial /
-- composite forms to keep writes cheap.

ALTER TABLE product_reviews ADD COLUMN verified_purchase INTEGER NOT NULL DEFAULT 0;
ALTER TABLE product_reviews ADD COLUMN photo_url TEXT DEFAULT NULL;
ALTER TABLE product_reviews ADD COLUMN helpful_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE product_reviews ADD COLUMN status TEXT NOT NULL DEFAULT 'published';
ALTER TABLE product_reviews ADD COLUMN review_token TEXT;

ALTER TABLE orders ADD COLUMN review_request_sent_at TEXT DEFAULT NULL;

-- Magic-link lookup — review_token is unguessable so the partial index
-- stays tiny (only tokenised rows are indexed).
CREATE UNIQUE INDEX IF NOT EXISTS idx_pr_token
  ON product_reviews(review_token)
  WHERE review_token IS NOT NULL;

-- PDP read path: list all published reviews for a product.
CREATE INDEX IF NOT EXISTS idx_pr_product_status
  ON product_reviews(product_id, status, created_at DESC);

-- Scheduled worker query: find orders that need a review-request email.
CREATE INDEX IF NOT EXISTS idx_orders_review_eligible
  ON orders(delivery_confirmed_at, review_request_sent_at)
  WHERE delivery_confirmed_at IS NOT NULL
    AND review_request_sent_at IS NULL;
