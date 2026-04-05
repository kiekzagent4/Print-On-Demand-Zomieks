-- 0055: Fix AI generation log columns (idempotent via INSERT OR IGNORE)
-- These columns are also created by auto-migrate.ts alterStatements.
-- This migration is a no-op if columns already exist (SQLite ALTER TABLE
-- with duplicate column names throws, but we handle this via a marker table).
-- The auto-migrate system is the authoritative source for these columns.

CREATE TABLE IF NOT EXISTS _migration_markers (migration_id TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (datetime('now')));
INSERT OR IGNORE INTO _migration_markers (migration_id) VALUES ('0055_ai_gen_columns');
