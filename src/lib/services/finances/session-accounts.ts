import type { QueryFunction } from "@/lib/db";
import { withTransaction } from "@/lib/db";

import type { StoredAccount } from "./accounts";
import {
  assignAccountUids,
  listStoredAccounts,
  upsertAccounts,
} from "./accounts";
import type { ActivateConnectionParams } from "./connections";
import { activateConnectionByState } from "./connections";
import { replacePendingTransactions } from "./transactions";
import type { BankAccountInfo } from "./types";

type AccountMatcher = (
  stored: StoredAccount,
  candidate: BankAccountInfo
) => boolean;

const sameHash: AccountMatcher = (stored, candidate) =>
  candidate.identificationHash !== null &&
  candidate.identificationHash === stored.identificationHash;

/** From most to least certain. */
const MATCHERS: AccountMatcher[] = [
  (stored, candidate) =>
    sameHash(stored, candidate) && candidate.currency === stored.currency,
  (stored, candidate) =>
    sameHash(stored, candidate) &&
    (candidate.currency === null || stored.currency === null),
  (stored, candidate) => candidate.uid === stored.uid,
];

/**
 * The uid each stored account has in a new bank session, or null when the
 * session does not include it. Uids change with every session, so accounts are
 * matched by identification hash, and by currency when several share a hash.
 * Each matcher runs over every account before the next one, so a loose match
 * never takes the account that another one matches exactly.
 */
export function matchSessionUids(
  stored: StoredAccount[],
  sessionAccounts: BankAccountInfo[]
): Map<string, string | null> {
  const unclaimed = new Set(sessionAccounts);
  const uids = new Map<string, string | null>(
    stored.map((account) => [account.id, null])
  );

  for (const matches of MATCHERS) {
    for (const account of stored) {
      if (uids.get(account.id) !== null) continue;
      const match = [...unclaimed].find((candidate) =>
        matches(account, candidate)
      );
      if (!match) continue;
      unclaimed.delete(match);
      uids.set(account.id, match.uid);
    }
  }
  return uids;
}

/**
 * Saves the accounts of a new bank session. On a re-authorized connection the
 * stored accounts keep their rows, and so their balances and movements.
 */
async function storeSessionAccounts(
  connectionId: string,
  sessionAccounts: BankAccountInfo[],
  runQuery: QueryFunction
): Promise<StoredAccount[]> {
  const stored = await listStoredAccounts(connectionId, runQuery);
  if (stored.length > 0) {
    const uids = matchSessionUids(stored, sessionAccounts);
    await assignAccountUids(connectionId, uids, runQuery);
    for (const [accountId, uid] of uids) {
      // Without further syncs nothing would ever settle these.
      if (uid === null) {
        await replacePendingTransactions(accountId, [], runQuery);
      }
    }
  }
  return upsertAccounts(connectionId, sessionAccounts, runQuery);
}

export interface SaveBankSessionParams extends ActivateConnectionParams {
  accounts: BankAccountInfo[];
}

/**
 * Puts a new bank session and its accounts on the connection waiting for
 * `state`, or returns null when there is none. Both are saved together: a
 * session next to the previous session's uids could never sync.
 */
export async function saveBankSession({
  accounts,
  ...session
}: SaveBankSessionParams): Promise<{
  connectionId: string;
  accounts: StoredAccount[];
} | null> {
  return withTransaction(async (runQuery) => {
    const connection = await activateConnectionByState(session, runQuery);
    if (!connection) return null;
    return {
      connectionId: connection.id,
      accounts: await storeSessionAccounts(connection.id, accounts, runQuery),
    };
  });
}
