import type { StoredAccount } from "./accounts";
import {
  assignAccountUids,
  listStoredAccounts,
  upsertAccounts,
} from "./accounts";
import { replacePendingTransactions } from "./transactions";
import type { BankAccountInfo } from "./types";

/**
 * The uid each stored account has in a new bank session, or null when the
 * session does not include it. Uids change with every session, so accounts are
 * matched by identification hash, and by currency when several share a hash.
 */
export function matchSessionUids(
  stored: StoredAccount[],
  sessionAccounts: BankAccountInfo[]
): Map<string, string | null> {
  const unclaimed = new Set(sessionAccounts);

  function claim(account: StoredAccount): string | null {
    const candidates = [...unclaimed];
    const sameHash = candidates.filter(
      (candidate) =>
        candidate.identificationHash !== null &&
        candidate.identificationHash === account.identificationHash
    );
    const match =
      sameHash.find((candidate) => candidate.currency === account.currency) ??
      sameHash[0] ??
      candidates.find((candidate) => candidate.uid === account.uid);
    if (!match) return null;
    unclaimed.delete(match);
    return match.uid;
  }

  return new Map(stored.map((account) => [account.id, claim(account)]));
}

/**
 * Saves the accounts of a new bank session. On a re-authorized connection the
 * stored accounts keep their rows, and so their balances and movements.
 */
export async function storeSessionAccounts(
  connectionId: string,
  sessionAccounts: BankAccountInfo[]
): Promise<StoredAccount[]> {
  const stored = await listStoredAccounts(connectionId);
  if (stored.length > 0) {
    const uids = matchSessionUids(stored, sessionAccounts);
    await assignAccountUids(connectionId, uids);
    for (const [accountId, uid] of uids) {
      // Without further syncs nothing would ever settle these.
      if (uid === null) await replacePendingTransactions(accountId, []);
    }
  }
  return upsertAccounts(connectionId, sessionAccounts);
}
