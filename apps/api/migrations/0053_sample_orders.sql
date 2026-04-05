-- Sample orders: allow sellers to purchase their own products at base cost
ALTER TABLE orders ADD COLUMN order_type TEXT NOT NULL DEFAULT 'regular';
-- Values: 'regular' | 'sample'
