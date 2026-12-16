import type { StoredAccount } from "./accounts";
import { listAccountsForConnection } from "./accounts";
import { latestBalances } from "./balances";
import { findConnectionForUser } from "./connections";
import { monthKey, startOfMonthUtc } from "./dates";
import { accountDisplayName, maskIban, pickDisplayBalance } from "./display";
import type { BankCardData, MoneyAmount } from "./overview";
import { toBankCard } from "./overview";
import type { MovementSearch } from "./search";
import { isSearching, matchesSearch } from "./search";
import type { StoredTransaction } from "./transactions";
import { listAvailableMonths, listTransactions } from "./transactions";
import type { AccountBalance } from "./types";

export interface AccountCardData {
  id: string;
  title: string;
  ibanMasked: string | null;
  balance: AccountBalance | null;
  /** False when the current bank session does not include the account. */
  hasAccess: boolean;
}

export interface BankDetailData {
  bank: BankCardData;
  accounts: AccountCardData[];
  canReauthorize: boolean;
  allTotals: MoneyAmount[];
  selectedAccountId: string | null;
  months: string[];
  selectedMonth: string | null;
  /** The month's movements, or the matches when `history` is set. */
  transactions: StoredTransaction[];
  /** The search over every stored month, if there is one. */
  history: MovementSearch | null;
}

/**
 * Banks can end a consent early, which shows up as a failed sync. An account
 * left out of the last authorization only comes back with a new one.
 */
function needsAuthorization(
  bank: BankCardData,
  accounts: StoredAccount[]
): boolean {
  return (
    bank.consent.kind !== "active" ||
    bank.lastSyncError !== null ||
    accounts.length === 0 ||
    accounts.some((account) => account.uid === null)
  );
}

export async function getBankDetail(
  userId: string,
  connectionId: string,
  params: {
    accountId: string | null;
    month: string | null;
    history: MovementSearch | null;
    now: Date;
  }
): Promise<BankDetailData | null> {
  const connection = await findConnectionForUser(userId, connectionId);
  if (!connection || connection.status !== "active") return null;

  const [accounts, months] = await Promise.all([
    listAccountsForConnection(userId, connection.id),
    listAvailableMonths(userId, connection.id),
  ]);
  const balances = await latestBalances(accounts.map((account) => account.id));
  const bank = toBankCard(connection, accounts, balances, params.now);

  const selectedAccountId = accounts.some(
    (account) => account.id === params.accountId
  )
    ? params.accountId
    : null;
  const selectedMonth =
    params.month !== null && months.includes(params.month)
      ? params.month
      : (months[0] ?? null);

  const history =
    params.history && isSearching(params.history) ? params.history : null;

  const stored = await listTransactions(userId, connection.id, {
    accountId: selectedAccountId,
    // Without stored booked months there is nothing to file, but pending still show.
    month: history
      ? null
      : (selectedMonth ?? monthKey(startOfMonthUtc(params.now))),
  });

  return {
    bank,
    accounts: accounts.map((account) => ({
      id: account.id,
      title: accountDisplayName(account),
      ibanMasked: maskIban(account.ibanLast4),
      balance: pickDisplayBalance(balances.get(account.id) ?? []),
      hasAccess: account.uid !== null,
    })),
    canReauthorize: needsAuthorization(bank, accounts),
    allTotals: bank.totals,
    selectedAccountId,
    months,
    selectedMonth,
    transactions: history
      ? stored.filter((tx) => matchesSearch(tx, history))
      : stored,
    history,
  };
}
