import { randomBytes } from "crypto";

import type { QueryFunction } from "@/lib/db";
import { query } from "@/lib/db";

import { isUuid } from "./ids";
import type { PsuType } from "./types";

const MIN_SYNC_INTERVAL_MS = 60 * 60 * 1000;
const FAILURES_BEFORE_NOTICE = 2;
const CONSENT_REMINDER_MS = 7 * 24 * 60 * 60 * 1000;

interface BankConnectionBase {
  id: string;
  aspspName: string;
  aspspCountry: string;
  aspspLogo: string | null;
  psuType: PsuType;
  createdAt: string;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
}

export type BankConnection = BankConnectionBase &
  (
    | { status: "pending"; state: string }
    | { status: "active"; sessionId: string; validUntil: string }
  );

interface BankConnectionRow {
  id: string;
  aspsp_name: string;
  aspsp_country: string;
  aspsp_logo: string | null;
  psu_type: PsuType;
  status: "pending" | "active";
  state: string | null;
  session_id: string | null;
  valid_until: Date | null;
  last_synced_at: Date | null;
  last_sync_error: string | null;
  created_at: Date;
}

const CONNECTION_COLUMNS = `id, aspsp_name, aspsp_country, aspsp_logo, psu_type, status, state,
  session_id, valid_until, last_synced_at, last_sync_error, created_at`;

function newState(): string {
  return randomBytes(24).toString("hex");
}

export interface CreatePendingConnectionParams {
  userId: string;
  aspspName: string;
  aspspCountry: string;
  aspspLogo: string | null;
  psuType: PsuType;
}

export async function createPendingConnection(
  params: CreatePendingConnectionParams
): Promise<{ id: string; state: string }> {
  const state = newState();
  const result = await query(
    `INSERT INTO bank_connections (user_id, aspsp_name, aspsp_country, aspsp_logo, psu_type, state)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [
      params.userId,
      params.aspspName,
      params.aspspCountry,
      params.aspspLogo,
      params.psuType,
      state,
    ]
  );
  return { id: (result.rows[0] as { id: string }).id, state };
}

/**
 * Prepares an active connection for a new bank authorization. Its current
 * session stays in use until the callback replaces it. An unfinished attempt
 * keeps its state, so starting again (another tab) does not break it.
 */
export async function setReauthorizationState(
  userId: string,
  connectionId: string
): Promise<string | null> {
  if (!isUuid(connectionId)) return null;
  const result = await query(
    `UPDATE bank_connections
     SET state = COALESCE(state, $3)
     WHERE user_id = $1 AND id = $2 AND status = 'active' AND discarded_at IS NULL
     RETURNING state`,
    [userId, connectionId, newState()]
  );
  const row = result.rows[0] as { state: string } | undefined;
  return row?.state ?? null;
}

export interface ActivateConnectionParams {
  userId: string;
  state: string;
  sessionId: string;
  validUntil: string;
}

// Ownership and one-time use are both enforced in the WHERE clause: only a row
// of this user with this state gets the session, and its state is cleared. The
// row is pending on a first connection and active on a re-authorization.
export async function activateConnectionByState(
  params: ActivateConnectionParams,
  runQuery: QueryFunction = query
): Promise<{ id: string } | null> {
  const result = await runQuery(
    `UPDATE bank_connections
     SET status = 'active', state = NULL, session_id = $3, valid_until = $4,
         replaced_session_ids = CASE
           WHEN session_id IS NULL THEN replaced_session_ids
           ELSE array_append(replaced_session_ids, session_id)
         END,
         consent_reminder_sent_at = NULL
     WHERE state = $1 AND user_id = $2 AND discarded_at IS NULL
     RETURNING id`,
    [params.state, params.userId, params.sessionId, params.validUntil]
  );
  if (result.rowCount !== 1) return null;
  return { id: (result.rows[0] as { id: string }).id };
}

function toIso(date: Date | null): string | null {
  return date ? date.toISOString() : null;
}

function toBankConnection(row: BankConnectionRow): BankConnection {
  const base: BankConnectionBase = {
    id: row.id,
    aspspName: row.aspsp_name,
    aspspCountry: row.aspsp_country,
    aspspLogo: row.aspsp_logo,
    psuType: row.psu_type,
    createdAt: row.created_at.toISOString(),
    lastSyncedAt: toIso(row.last_synced_at),
    lastSyncError: row.last_sync_error,
  };

  if (row.status === "active" && row.session_id && row.valid_until) {
    return {
      ...base,
      status: "active",
      sessionId: row.session_id,
      validUntil: row.valid_until.toISOString(),
    };
  }
  return { ...base, status: "pending", state: row.state ?? "" };
}

export async function findConnectionForUser(
  userId: string,
  connectionId: string
): Promise<BankConnection | null> {
  if (!isUuid(connectionId)) return null;
  const result = await query(
    `SELECT ${CONNECTION_COLUMNS}
     FROM bank_connections
     WHERE user_id = $1 AND id = $2 AND discarded_at IS NULL`,
    [userId, connectionId]
  );
  const row = result.rows[0] as BankConnectionRow | undefined;
  return row ? toBankConnection(row) : null;
}

/**
 * Sessions that re-authorizations replaced. They are not revoked at that point,
 * so they may still give access to the bank until they expire.
 */
export async function listReplacedSessionIds(
  userId: string,
  connectionId: string
): Promise<string[]> {
  if (!isUuid(connectionId)) return [];
  const result = await query(
    `SELECT replaced_session_ids
     FROM bank_connections
     WHERE user_id = $1 AND id = $2`,
    [userId, connectionId]
  );
  const row = result.rows[0] as { replaced_session_ids: string[] } | undefined;
  return row?.replaced_session_ids ?? [];
}

/** Hides a pending attempt; the row stays in the DB. */
export async function discardConnection(
  userId: string,
  connectionId: string
): Promise<boolean> {
  if (!isUuid(connectionId)) return false;
  const result = await query(
    `UPDATE bank_connections
     SET discarded_at = NOW(), state = NULL
     WHERE user_id = $1 AND id = $2 AND status = 'pending' AND discarded_at IS NULL`,
    [userId, connectionId]
  );
  return result.rowCount === 1;
}

/**
 * Deletes a connection of any status; its accounts, balances and movements go
 * with it (ON DELETE CASCADE). Revoking the bank session is the caller's job.
 */
export async function deleteConnection(
  userId: string,
  connectionId: string
): Promise<boolean> {
  if (!isUuid(connectionId)) return false;
  const result = await query(
    `DELETE FROM bank_connections WHERE user_id = $1 AND id = $2`,
    [userId, connectionId]
  );
  return result.rowCount === 1;
}

export async function countMovementsForConnection(
  userId: string,
  connectionId: string
): Promise<number> {
  if (!isUuid(connectionId)) return 0;
  const result = await query(
    `SELECT COUNT(*) AS count
     FROM bank_transactions t
     JOIN bank_accounts a ON a.id = t.account_id
     JOIN bank_connections c ON c.id = a.connection_id
     WHERE c.user_id = $1 AND c.id = $2`,
    [userId, connectionId]
  );
  const row = result.rows[0] as { count: string } | undefined;
  return Number(row?.count ?? 0);
}

/** An error extends the streak of failures; a success clears it. */
export async function recordSyncResult(
  connectionId: string,
  result: { at: Date; error: string | null }
): Promise<void> {
  await query(
    `UPDATE bank_connections
     SET last_synced_at = $2,
         last_sync_error = $3,
         consecutive_sync_failures =
           CASE WHEN $3::text IS NULL THEN 0 ELSE consecutive_sync_failures + 1 END,
         sync_failure_notified_at =
           CASE WHEN $3::text IS NULL THEN NULL ELSE sync_failure_notified_at END
     WHERE id = $1`,
    [connectionId, result.at, result.error]
  );
}

export interface ConnectionToSync {
  id: string;
  userId: string;
  aspspName: string;
  userEmail: string;
}

interface ConnectionToSyncRow {
  id: string;
  user_id: string;
  aspsp_name: string;
  user_email: string;
}

/**
 * Every user's active connections with a valid consent. For the scheduled job
 * only: it is not scoped to a user. Recently synced ones are skipped, so a run
 * delivered twice does not count as two failures.
 */
export async function listConnectionsToSync(
  now: Date
): Promise<ConnectionToSync[]> {
  const result = await query(
    `SELECT c.id, c.user_id, c.aspsp_name, u.email AS user_email
     FROM bank_connections c
     JOIN "user" u ON u.id = c.user_id
     WHERE c.status = 'active' AND c.discarded_at IS NULL AND c.valid_until > $1
       AND (c.last_synced_at IS NULL OR c.last_synced_at < $2)
     ORDER BY c.created_at`,
    [now, new Date(now.getTime() - MIN_SYNC_INTERVAL_MS)]
  );
  return (result.rows as ConnectionToSyncRow[]).map((row) => ({
    id: row.id,
    userId: row.user_id,
    aspspName: row.aspsp_name,
    userEmail: row.user_email,
  }));
}

/** True while a long enough streak of failures has not been emailed yet. */
export async function isSyncFailureNoticeDue(
  connectionId: string
): Promise<boolean> {
  const result = await query(
    `SELECT 1
     FROM bank_connections
     WHERE id = $1 AND consecutive_sync_failures >= $2
       AND sync_failure_notified_at IS NULL`,
    [connectionId, FAILURES_BEFORE_NOTICE]
  );
  return result.rows.length > 0;
}

export async function markSyncFailureNotified(
  connectionId: string,
  at: Date
): Promise<void> {
  await query(
    `UPDATE bank_connections SET sync_failure_notified_at = $2 WHERE id = $1`,
    [connectionId, at]
  );
}

export interface ConsentReminder {
  id: string;
  aspspName: string;
  userEmail: string;
  validUntil: Date;
}

interface ConsentReminderRow {
  id: string;
  aspsp_name: string;
  user_email: string;
  valid_until: Date;
}

/**
 * Every user's connections whose consent ends within 7 days, or already ended,
 * and whose owner has not been told. For the scheduled job only.
 */
export async function listConsentRemindersDue(
  now: Date
): Promise<ConsentReminder[]> {
  const result = await query(
    `SELECT c.id, c.aspsp_name, c.valid_until, u.email AS user_email
     FROM bank_connections c
     JOIN "user" u ON u.id = c.user_id
     WHERE c.status = 'active' AND c.discarded_at IS NULL
       AND c.valid_until <= $1 AND c.consent_reminder_sent_at IS NULL
     ORDER BY c.valid_until`,
    [new Date(now.getTime() + CONSENT_REMINDER_MS)]
  );
  return (result.rows as ConsentReminderRow[]).map((row) => ({
    id: row.id,
    aspspName: row.aspsp_name,
    userEmail: row.user_email,
    validUntil: row.valid_until,
  }));
}

export async function markConsentReminderSent(
  connectionId: string,
  at: Date
): Promise<void> {
  await query(
    `UPDATE bank_connections SET consent_reminder_sent_at = $2 WHERE id = $1`,
    [connectionId, at]
  );
}

export async function listConnectionsForUser(
  userId: string
): Promise<BankConnection[]> {
  const result = await query(
    `SELECT ${CONNECTION_COLUMNS}
     FROM bank_connections
     WHERE user_id = $1 AND discarded_at IS NULL
     ORDER BY created_at DESC`,
    [userId]
  );
  return (result.rows as BankConnectionRow[]).map(toBankConnection);
}
