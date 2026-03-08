-- Add size support to orders
ALTER TABLE orders ADD COLUMN tshirt_size TEXT DEFAULT 'M';
