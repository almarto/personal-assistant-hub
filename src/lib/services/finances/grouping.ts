import { sumAmounts } from "./display";
import type { MoneyAmount } from "./overview";
import type { StoredTransaction } from "./transactions";

export interface TransactionDay {
  date: string;
  total: MoneyAmount[];
  transactions: StoredTransaction[];
}

export interface TransactionMonth {
  /** `YYYY-MM`, or empty for movements without any date. */
  month: string;
  transactions: StoredTransaction[];
}

export function filingDate(tx: StoredTransaction): string {
  return tx.bookingDate ?? tx.valueDate ?? tx.transactionDate ?? "";
}

/** Newest key first; movements keep their order within each group. */
function groupByKey(
  transactions: StoredTransaction[],
  keyOf: (tx: StoredTransaction) => string
): Array<[string, StoredTransaction[]]> {
  const groups = new Map<string, StoredTransaction[]>();
  for (const tx of transactions) {
    const key = keyOf(tx);
    const group = groups.get(key);
    if (group) group.push(tx);
    else groups.set(key, [tx]);
  }
  return [...groups].sort(([a], [b]) => b.localeCompare(a));
}

export function groupByDay(
  transactions: StoredTransaction[]
): TransactionDay[] {
  return groupByKey(transactions, filingDate).map(([date, list]) => ({
    date,
    total: sumAmounts(list),
    transactions: list,
  }));
}

export function groupByMonth(
  transactions: StoredTransaction[]
): TransactionMonth[] {
  return groupByKey(transactions, (tx) => filingDate(tx).slice(0, 7)).map(
    ([month, list]) => ({ month, transactions: list })
  );
}
