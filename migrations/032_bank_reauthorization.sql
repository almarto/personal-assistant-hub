-- migrations/032_bank_reauthorization.sql

-- NULL uid: the account is not part of the connection's current bank session.
ALTER TABLE bank_accounts ALTER COLUMN uid DROP NOT NULL;

-- Reset by each new authorization.
ALTER TABLE bank_connections
    ADD COLUMN IF NOT EXISTS consent_reminder_sent_at TIMESTAMP WITH TIME ZONE;

-- transaction_id can change between requests; entry_reference is stable across
-- sessions. Where two rows share a reference only the oldest takes the new key.
WITH candidates AS (
    SELECT id, account_id,
           'ref:' || (raw->>'entry_reference') AS new_key,
           ROW_NUMBER() OVER (
               PARTITION BY account_id, raw->>'entry_reference'
               ORDER BY created_at, id
           ) AS position
    FROM bank_transactions
    WHERE status = 'booked' AND dedupe_key LIKE 'id:%'
      AND COALESCE(raw->>'entry_reference', '') <> ''
)
UPDATE bank_transactions t
SET dedupe_key = c.new_key
FROM candidates c
WHERE t.id = c.id AND c.position = 1
  AND NOT EXISTS (
      SELECT 1 FROM bank_transactions other
      WHERE other.account_id = c.account_id AND other.status = 'booked'
        AND other.dedupe_key = c.new_key
  );
