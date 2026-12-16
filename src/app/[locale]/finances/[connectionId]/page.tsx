import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { reauthorizeConnectionAction } from "@/app/actions/finances";
import { Link, redirect } from "@/i18n/routing";
import { auth } from "@/lib/auth";
import { countMovementsForConnection } from "@/lib/services/finances/connections";
import { getBankDetail } from "@/lib/services/finances/detail";
import type { AccountBalance } from "@/lib/services/finances/types";
import { PageLayout } from "@/systemUI/components/PageLayout/PageLayout";

import { BankLogo } from "../components/BankLogo";
import { ConsentBadge } from "../components/ConsentBadge";
import {
  countryName,
  formatDate,
  formatDateTime,
  formatMoney,
} from "../format";
import { AccountMovements } from "./components/AccountMovements";
import { DeleteBankDataButton } from "./components/DeleteBankDataButton";
import { ReauthorizeButton } from "./components/ReauthorizeButton";
import type { DetailSearchParams } from "./detail-params";
import { readDetailView } from "./detail-params";
import styles from "./page.module.css";

const BOOKED_TYPES = new Set(["ITBD", "CLBD"]);
const AVAILABLE_TYPES = new Set(["ITAV", "CLAV"]);

export default async function BankDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; connectionId: string }>;
  searchParams: Promise<DetailSearchParams>;
}) {
  const { locale, connectionId } = await params;
  const { account, month, history } = readDetailView(await searchParams);

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return redirect({
      href: {
        pathname: "/auth/signin",
        query: { callbackUrl: `/finances/${connectionId}` },
      },
      locale,
    });
  }

  const now = new Date();
  const [detail, movementCount] = await Promise.all([
    getBankDetail(session.user.id, connectionId, {
      accountId: account,
      month,
      history,
      now,
    }),
    countMovementsForConnection(session.user.id, connectionId),
  ]);
  if (!detail) notFound();

  const t = await getTranslations("Finances");
  const { bank } = detail;

  async function reauthorize(formData: FormData) {
    "use server";
    const result = await reauthorizeConnectionAction(formData);
    console.error("Re-authorizing a bank failed:", result.error);
    redirect({
      href: { pathname: "/finances", query: { error: "reauthorize_failed" } },
      locale,
    });
  }

  function balanceNote(balance: AccountBalance | null): string {
    if (!balance) return t("detail.noBalance");
    if (BOOKED_TYPES.has(balance.type)) return t("detail.balanceKind.booked");
    if (AVAILABLE_TYPES.has(balance.type)) {
      return t("detail.balanceKind.available");
    }
    return t("detail.balanceKind.other", { type: balance.type });
  }

  const carouselAccounts = detail.accounts.map((item) => ({
    id: item.id,
    title: item.title,
    subtitle: item.ibanMasked,
    balance: item.balance
      ? formatMoney(item.balance.amount, item.balance.currency, locale)
      : null,
    note: item.hasAccess ? balanceNote(item.balance) : t("detail.noAccess"),
  }));
  const allCard = {
    title: t("detail.allAccounts"),
    subtitle: null,
    balance:
      detail.allTotals.length > 0
        ? detail.allTotals
            .map((total) => formatMoney(total.amount, total.currency, locale))
            .join(" · ")
        : null,
    note: t("detail.allAccountsNote"),
  };
  const accountTitles =
    detail.selectedAccountId === null && detail.accounts.length > 1
      ? new Map(detail.accounts.map((item) => [item.id, item.title]))
      : null;

  return (
    <PageLayout theme="finances">
      <div className={styles.root}>
        <Link href="/finances" className={styles.backLink}>
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
          {t("detail.backToBanks")}
        </Link>

        <section className={styles.header}>
          <div className={styles.identity}>
            <BankLogo name={bank.aspspName} logo={bank.aspspLogo} size={60} />
            <div className={styles.identityText}>
              <div className={styles.titleRow}>
                <h1 className={styles.title}>{bank.aspspName}</h1>
                <ConsentBadge consent={bank.consent} />
              </div>
              <span className={styles.meta}>
                {countryName(bank.aspspCountry, locale)} ·{" "}
                {t(`psu.${bank.psuType}`)} ·{" "}
                {t("detail.consentUntil", {
                  date: formatDate(bank.validUntil, locale),
                })}
              </span>
            </div>
          </div>
          <div className={styles.syncArea}>
            <span className={styles.syncedAt}>
              <svg
                width="14"
                height="14"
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
              {bank.lastSyncedAt
                ? t("detail.syncedAt", {
                    when: formatDateTime(bank.lastSyncedAt, locale),
                  })
                : t("detail.neverSynced")}
            </span>
            {detail.canReauthorize && (
              <form action={reauthorize}>
                <input type="hidden" name="connectionId" value={bank.id} />
                <ReauthorizeButton />
              </form>
            )}
            <DeleteBankDataButton
              connectionId={bank.id}
              bankName={bank.aspspName}
              accountCount={detail.accounts.length}
              movementCount={movementCount}
            />
          </div>
        </section>

        {bank.lastSyncError && (
          <div role="status" className={styles.lastSyncError}>
            <strong>{t("detail.lastSyncError")}</strong>
            <pre className={styles.lastSyncErrorText}>{bank.lastSyncError}</pre>
          </div>
        )}

        <AccountMovements
          connectionId={bank.id}
          view={{
            account: detail.selectedAccountId,
            month: detail.selectedMonth,
            history: detail.history,
          }}
          allCard={allCard}
          accounts={carouselAccounts}
          months={detail.months}
          transactions={detail.transactions}
          currency={
            detail.allTotals.length === 1 ? detail.allTotals[0].currency : null
          }
          accountTitles={accountTitles}
          today={now.toISOString().slice(0, 10)}
        />
      </div>
    </PageLayout>
  );
}
