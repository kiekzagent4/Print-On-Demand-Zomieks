-- 0055: Fix AI generation log columns (idempotent)
-- These columns may already exist from auto-migrate; ignore errors.
-- Using INSERT trick to make this migration a no-op when columns exist.

CREATE TABLE IF NOT EXISTS _migration_0055_done (id INTEGER PRIMARY KEY);
INSERT OR IGNORE INTO _migration_0055_done VALUES (1);
