-- migrations/032_bank_reauthorization.sql

-- NULL uid: the account is not part of the connection's current bank session.
ALTER TABLE bank_accounts ALTER COLUMN uid DROP NOT NULL;

-- Reset by each new authorization.
ALTER TABLE bank_connections
    ADD COLUMN IF NOT EXISTS consent_reminder_sent_at TIMESTAMP WITH TIME ZONE;
