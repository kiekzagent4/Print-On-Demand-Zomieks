-- Migration 0011: Security hardening + performance indexes
-- 1. Add composite indexes for analytics queries (P16, P17)
-- 2. Add order status/date index (P16)
-- 3. Add allowed order status values

-- Performance: composite index on orders for analytics date+status filtering
CREATE INDEX IF NOT EXISTS idx_orders_seller_date_status
  ON orders(seller_id, created_at, status);

-- Performance: index on page_views for analytics queries (viewed_at already indexed in 0007)
-- Keeping this as a no-op for migration compatibility

-- Performance: index on checkout_events by seller and date
CREATE INDEX IF NOT EXISTS idx_checkout_events_seller_date
  ON checkout_events(seller_id, created_at);

-- Security: audit_log index for querying by admin 
CREATE INDEX IF NOT EXISTS idx_audit_log_admin
  ON audit_log(admin_id, created_at);

-- P20: Index for insights JOIN query (orders by product_id)
CREATE INDEX IF NOT EXISTS idx_orders_product_id
  ON orders(product_id, status);

-- P12: Index for admin products pagination
CREATE INDEX IF NOT EXISTS idx_products_updated_at
  ON products(updated_at DESC);

-- P12: Seller products by seller_id + updated_at
CREATE INDEX IF NOT EXISTS idx_products_seller_updated
  ON products(seller_id, updated_at DESC);
