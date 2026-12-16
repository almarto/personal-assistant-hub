import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";

import {
  filingDate,
  groupByDay,
  groupByMonth,
} from "@/lib/services/finances/grouping";
import type { MovementSearch } from "@/lib/services/finances/search";
import { splitMatch } from "@/lib/services/finances/search";
import type { StoredTransaction } from "@/lib/services/finances/transactions";
import { TRANSACTION_STATUS } from "@/lib/services/finances/types";

import {
  bankInitials,
  bankTint,
  capitalize,
  formatMoney,
  formatMonth,
} from "../../format";
import styles from "../page.module.css";

interface TransactionListProps {
  transactions: StoredTransaction[];
  /** Groups by day within a month, or by month across the history. */
  view: "month" | "history";
  /** The search these movements match: highlighted, and without day totals. */
  search: MovementSearch | null;
  /** Account titles by id, shown on each row when several accounts are listed. */
  accountTitles: Map<string, string> | null;
  today: string;
  emptyState: ReactNode;
  footer: ReactNode;
}

interface TransactionGroup {
  key: string;
  label: string;
  note: string;
  transactions: StoredTransaction[];
}

function Highlight({ text, search }: { text: string; search: string }) {
  const { before, match, after } = splitMatch(text, search);
  return (
    <>
      {before}
      {match && <mark className={styles.match}>{match}</mark>}
      {after}
    </>
  );
}

function isCredit(amount: string): boolean {
  return !amount.trim().startsWith("-") && Number(amount) !== 0;
}

export function TransactionList({
  transactions,
  view,
  search,
  accountTitles,
  today,
  emptyState,
  footer,
}: TransactionListProps) {
  const t = useTranslations("Finances.detail");
  const locale = useLocale();
  const searchText = search?.text ?? "";
  const pending = transactions.filter(
    (tx) => tx.status === TRANSACTION_STATUS.PENDING
  );
  const booked = transactions.filter(
    (tx) => tx.status === TRANSACTION_STATUS.BOOKED
  );
  const dayFormat = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const shortDayFormat = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

  function dayLabel(date: string): string {
    if (!date) return "—";
    const label = dayFormat.format(new Date(`${date}T00:00:00Z`));
    return date === today
      ? `${t("today")} · ${label}`
      : capitalize(label, locale);
  }

  function money(amount: string, currency: string): string {
    return formatMoney(amount, currency, locale, { signed: true });
  }

  function rowText(tx: StoredTransaction): {
    title: string;
    detail: ReactNode;
  } {
    const title = tx.counterparty ?? tx.description ?? t("unknownMovement");
    const date = filingDate(tx);
    const when =
      view === "history" && date
        ? shortDayFormat.format(new Date(`${date}T00:00:00Z`))
        : null;
    const description = tx.counterparty ? tx.description : null;
    const account = accountTitles?.get(tx.accountId) ?? null;
    if (!when && !description && !account) return { title, detail: null };
    return {
      title,
      detail: (
        <span className={styles.txDetail}>
          {when}
          {when && description && " · "}
          {description && <Highlight text={description} search={searchText} />}
          {(when || description) && account && " · "}
          {account}
        </span>
      ),
    };
  }

  const groups: TransactionGroup[] =
    view === "history"
      ? groupByMonth(booked).map((group) => ({
          key: group.month,
          label: group.month
            ? capitalize(formatMonth(group.month, locale), locale)
            : "—",
          note: t("search.count", { count: group.transactions.length }),
          transactions: group.transactions,
        }))
      : groupByDay(booked).map((group) => ({
          key: group.date,
          label: dayLabel(group.date),
          // While searching, a total would only add up the matches.
          note: search
            ? ""
            : group.total
                .map((total) => money(total.amount, total.currency))
                .join(" · "),
          transactions: group.transactions,
        }));
  const isEmpty = search ? transactions.length === 0 : booked.length === 0;

  return (
    <div className={styles.movementsCard}>
      {pending.length > 0 && (
        <div className={styles.pendingBlock}>
          <div className={styles.pendingBlockHeader}>
            <span className={styles.pendingBlockTitle}>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </svg>
              {t("pendingHeading", { count: pending.length })}
            </span>
            <span className={styles.pendingBlockNote}>{t("pendingNote")}</span>
          </div>
          <ul className={styles.pendingList}>
            {pending.map((tx) => {
              const text = rowText(tx);
              return (
                <li key={tx.id} className={styles.pendingTx}>
                  <span className={styles.pendingAvatar} aria-hidden="true">
                    {bankInitials(text.title)}
                  </span>
                  <div className={styles.txText}>
                    <span className={styles.txTitleRow}>
                      <span className={styles.txTitle}>
                        <Highlight text={text.title} search={searchText} />
                      </span>
                      <span className={styles.pendingTag}>
                        {t("pendingTag")}
                      </span>
                    </span>
                    {text.detail}
                    <span className={styles.pendingMayChange}>
                      {t("pendingMayChange")}
                    </span>
                  </div>
                  <span className={styles.pendingAmount}>
                    ≈ {money(tx.amount, tx.currency)}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {isEmpty && emptyState}

      {groups.map((group) => (
        <section key={group.key} aria-label={group.label}>
          <div className={styles.dayHeader}>
            <span className={styles.dayLabel}>{group.label}</span>
            <span className={styles.dayTotal}>{group.note}</span>
          </div>
          <ul className={styles.txList}>
            {group.transactions.map((tx) => {
              const text = rowText(tx);
              const credit = isCredit(tx.amount);
              return (
                <li key={tx.id} className={styles.txRow}>
                  <span
                    className={styles.txAvatar}
                    style={{ background: bankTint(text.title) }}
                    aria-hidden="true"
                  >
                    {bankInitials(text.title)}
                  </span>
                  <div className={styles.txText}>
                    <span className={styles.txTitle}>
                      <Highlight text={text.title} search={searchText} />
                    </span>
                    {text.detail}
                  </div>
                  <span
                    className={`${styles.txAmount} ${credit ? styles.txCredit : ""}`}
                  >
                    {money(tx.amount, tx.currency)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {footer}
    </div>
  );
}
