-- migrations/031_bank_sync_failures.sql

-- Failed syncs in a row, and when the owner was emailed about that streak.
-- Both are reset by the next successful sync.
ALTER TABLE bank_connections
    ADD COLUMN IF NOT EXISTS consecutive_sync_failures INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS sync_failure_notified_at TIMESTAMP WITH TIME ZONE;
