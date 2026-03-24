-- Track when admin downloads print files for an order
ALTER TABLE orders ADD COLUMN print_downloaded_at TEXT DEFAULT NULL;
ALTER TABLE orders ADD COLUMN print_downloaded_by TEXT DEFAULT NULL;
