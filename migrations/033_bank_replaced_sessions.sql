-- migrations/033_bank_replaced_sessions.sql

-- Sessions replaced by a re-authorization. They are kept so that deleting the
-- bank's data can revoke them too.
ALTER TABLE bank_connections
    ADD COLUMN IF NOT EXISTS replaced_session_ids TEXT[] NOT NULL DEFAULT '{}';
