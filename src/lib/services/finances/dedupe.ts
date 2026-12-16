import { createHash } from "crypto";

import type { BankTransactionRecord } from "./types";

/**
 * `entryReference` is stable across bank sessions. `transactionId` can change
 * between requests, so it is only used when there is no reference.
 */
export function transactionDedupeKey(tx: BankTransactionRecord): string {
  if (tx.entryReference) return `ref:${tx.entryReference}`;
  if (tx.transactionId) return `id:${tx.transactionId}`;
  const fields = [tx.bookingDate, tx.amount, tx.currency, tx.description]
    .map((field) => field ?? "")
    .join("|");
  return `hash:${createHash("sha256").update(fields).digest("hex")}`;
}
