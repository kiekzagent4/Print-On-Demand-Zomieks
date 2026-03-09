-- Migration 0026: Performance indexes for common query patterns
-- Adds composite indexes to speed up frequently-used filters and sorts.

-- Orders: frequently filtered by seller + status
CREATE INDEX IF NOT EXISTS idx_orders_seller_status ON orders(seller_id, status);

-- Orders: seller dashboard sorted by newest first
CREATE INDEX IF NOT EXISTS idx_orders_seller_created ON orders(seller_id, created_at DESC);

-- Orders: admin/status pages sorted by newest first
CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(status, created_at DESC);

-- Products: seller product list sorted by newest first
CREATE INDEX IF NOT EXISTS idx_products_seller_created ON products(seller_id, created_at DESC);

-- Note: products.is_active does not exist; products use a "status" column instead.
-- Note: sellers.store_slug already has a UNIQUE index (idx_sellers_store_slug) from 0007.

-- Page views: queried by seller + date range (page_views has seller_id, not store_slug)
CREATE INDEX IF NOT EXISTS idx_page_views_seller_date ON page_views(seller_id, viewed_at DESC);

-- Note: checkout_events(seller_id, created_at) already indexed in 0007 (idx_checkout_events_seller).

-- Notifications: queried by seller + read status, newest first
-- Column is "read" (INTEGER), not "is_read"
CREATE INDEX IF NOT EXISTS idx_notifications_seller_read ON notifications(seller_id, read, created_at DESC);

-- Note: webhook_processed.idempotency_key is the PRIMARY KEY, so an extra index is unnecessary.
