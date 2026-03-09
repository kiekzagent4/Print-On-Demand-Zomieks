-- Webhook idempotency table to prevent replay attacks
CREATE TABLE IF NOT EXISTS webhook_processed (
  idempotency_key TEXT PRIMARY KEY,
  endpoint TEXT NOT NULL,
  status_code INTEGER NOT NULL DEFAULT 200,
  processed_at TEXT NOT NULL DEFAULT (datetime('now')),
  payload_json TEXT
);

CREATE INDEX IF NOT EXISTS idx_webhook_processed_endpoint ON webhook_processed(endpoint);
CREATE INDEX IF NOT EXISTS idx_webhook_processed_at ON webhook_processed(processed_at);
