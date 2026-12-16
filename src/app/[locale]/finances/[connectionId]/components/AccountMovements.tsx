"use client";

import { ArrowLeft, History } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";

import { Link, useRouter } from "@/i18n/routing";
import type { MovementSearch } from "@/lib/services/finances/search";
import {
  EMPTY_SEARCH,
  isSearching,
  matchesSearch,
} from "@/lib/services/finances/search";
import type { StoredTransaction } from "@/lib/services/finances/transactions";

import { formatMonth } from "../../format";
import type { DetailView } from "../detail-params";
import { detailHref, historyEditHref, historyToAdopt } from "../detail-params";
import styles from "../page.module.css";
import type { CarouselCard } from "./AccountCarousel";
import { AccountCarousel } from "./AccountCarousel";
import { MonthSwitcher } from "./MonthSwitcher";
import { MovementSearchBar } from "./MovementSearchBar";
import { TransactionList } from "./TransactionList";

const TYPING_PAUSE_MS = 300;

interface AccountMovementsProps {
  connectionId: string;
  /** What the server rendered, with the account and month it settled on. */
  view: DetailView;
  allCard: Omit<CarouselCard, "id" | "href">;
  accounts: Array<Omit<CarouselCard, "href">>;
  /** `YYYY-MM`, newest first. */
  months: string[];
  /** The month's movements, or the matches of `view.history`. */
  transactions: StoredTransaction[];
  /** The bank's only currency; null when its accounts use several. */
  currency: string | null;
  accountTitles: Map<string, string> | null;
  today: string;
}

/**
 * The accounts and their movements. Searching filters the month here in the
 * browser; a history search lives in the address and the server answers it.
 */
export function AccountMovements({
  connectionId,
  view,
  allCard,
  accounts,
  months,
  transactions,
  currency,
  accountTitles,
  today,
}: AccountMovementsProps) {
  const t = useTranslations("Finances.detail");
  const locale = useLocale();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  // What is typed wins over the address, except after Back or Forward.
  const [search, setSearch] = useState<MovementSearch>(
    view.history ?? EMPTY_SEARCH
  );
  // The view being navigated to. Every navigation builds on it, so a quick
  // second action never undoes one the server has not answered yet.
  const [target, setTarget] = useState(view);
  const [arrivedView, setArrivedView] = useState(view);

  if (view !== arrivedView) {
    setArrivedView(view);
    setTarget(view);
    const adopted = historyToAdopt(target, view);
    if (adopted) setSearch(adopted);
  }

  useEffect(() => {
    const href = historyEditHref(connectionId, target, search);
    if (!href) return;
    const timer = setTimeout(() => {
      setTarget({ ...target, history: isSearching(search) ? search : null });
      startTransition(() => router.replace(href, { scroll: false }));
    }, TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [connectionId, target, search, router]);

  function open(next: DetailView) {
    setTarget(next);
    startTransition(() =>
      router.push(detailHref(connectionId, next), { scroll: false })
    );
  }

  const isHistory = view.history !== null;
  const typedSearch = isSearching(search) ? search : null;
  // In the history, the results belong to the search the server answered.
  const shownSearch = view.history ?? typedSearch;
  const shown =
    !isHistory && typedSearch
      ? transactions.filter((tx) => matchesSearch(tx, typedSearch))
      : transactions;

  const monthName = view.month ? formatMonth(view.month, locale) : null;
  const oldestMonth = months.at(-1);
  const monthView: DetailView = { ...target, history: null };

  function accountView(account: string | null): DetailView {
    return {
      ...target,
      account,
      history: target.history ? typedSearch : null,
    };
  }

  function clearSearch() {
    setSearch(EMPTY_SEARCH);
    if (target.history) open(monthView);
  }

  function historyButton(className: string) {
    return (
      <button
        type="button"
        className={className}
        onClick={() => open({ ...target, history: search })}
      >
        <History size={18} aria-hidden="true" />
        {t("search.searchHistory")}
      </button>
    );
  }

  function emptyState() {
    if (!shownSearch) {
      return (
        <p className={styles.emptyMovements}>
          {months.length === 0 ? t("noMonths") : t("noMovements")}
        </p>
      );
    }
    const title = isHistory
      ? t("search.emptyHistory")
      : monthName && t("search.emptyMonth", { month: monthName });
    return (
      <div className={styles.emptySearch}>
        {title && <p className={styles.emptySearchTitle}>{title}</p>}
        <p className={styles.emptySearchText}>
          {t("search.emptyHint")}
          {isHistory &&
            oldestMonth &&
            ` ${t("search.storedSince", { month: formatMonth(oldestMonth, locale) })}`}
        </p>
        {!isHistory && historyButton(styles.searchHistory)}
      </div>
    );
  }

  return (
    <>
      <AccountCarousel
        allCard={{
          ...allCard,
          href: detailHref(connectionId, accountView(null)),
        }}
        accounts={accounts.map((account) => ({
          ...account,
          href: detailHref(connectionId, accountView(account.id)),
        }))}
        selectedAccountId={view.account}
        onNavigate={(account) => setTarget(accountView(account))}
      />

      <section className={styles.movements}>
        <div className={styles.movementsHeader}>
          <h2 className={styles.movementsTitle}>{t("movements")}</h2>
          {isHistory ? (
            <Link
              href={detailHref(connectionId, monthView)}
              scroll={false}
              className={styles.backToMonth}
              onNavigate={() => setTarget(monthView)}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              {monthName
                ? t("search.backToMonth", { month: monthName })
                : t("search.backToMovements")}
            </Link>
          ) : (
            <MonthSwitcher
              months={months}
              selectedMonth={view.month}
              hrefFor={(month) =>
                detailHref(connectionId, { ...monthView, month })
              }
              onNavigate={(month) => setTarget({ ...monthView, month })}
            />
          )}
        </div>

        <MovementSearchBar
          search={search}
          onChange={setSearch}
          currency={currency}
        />

        {shownSearch && (
          <div className={styles.searchSummary}>
            <span role="status">
              <strong className={styles.searchCount}>
                {t("search.count", { count: shown.length })}
              </strong>{" "}
              {isHistory
                ? t("search.inHistory")
                : monthName && t("search.inMonth", { month: monthName })}
            </span>
            <button
              type="button"
              className={styles.searchLink}
              onClick={clearSearch}
            >
              {t("search.clear")}
            </button>
          </div>
        )}

        <div
          aria-busy={isPending}
          className={isPending ? styles.movementsLoading : undefined}
        >
          <TransactionList
            transactions={shown}
            view={isHistory ? "history" : "month"}
            search={shownSearch}
            accountTitles={accountTitles}
            today={today}
            emptyState={emptyState()}
            footer={
              !isHistory && shownSearch && shown.length > 0 ? (
                <div className={styles.historyFooter}>
                  {historyButton(styles.searchLink)}
                </div>
              ) : null
            }
          />
        </div>
      </section>
    </>
  );
}
