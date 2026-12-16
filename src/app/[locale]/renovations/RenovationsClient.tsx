"use client";

import {
  ChartPie,
  ClipboardList,
  HandCoins,
  type LucideIcon,
  PiggyBank,
  Users,
  Wallet,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";

import {
  RenovationAccount,
  RenovationGroup,
  RenovationLoan,
  RenovationLoanRepayment,
  RenovationPayment,
  RenovationTask,
} from "@/lib/types/renovations";
import { BottomBar } from "@/systemUI/components/BottomBar/BottomBar";
import { PageLayout } from "@/systemUI/components/PageLayout/PageLayout";

import { BudgetTab } from "./components/BudgetTab";
import { GroupsTab } from "./components/GroupsTab";
import { MoneyBorrowedTab } from "./components/MoneyBorrowedTab";
import { PaymentsTab } from "./components/PaymentsTab";
import { SummaryTab } from "./components/SummaryTab";
import { TasksTab } from "./components/TasksTab";
import { parseTab, type Tab, TABS } from "./lib/tabs";
import styles from "./page.module.css";

const TAB_ICONS: Record<Tab, LucideIcon> = {
  summary: ChartPie,
  groups: Users,
  tasks: ClipboardList,
  budgets: PiggyBank,
  loans: HandCoins,
  payments: Wallet,
};

interface RenovationsClientProps {
  accounts: RenovationAccount[];
  loans: RenovationLoan[];
  repayments: RenovationLoanRepayment[];
  tasks: RenovationTask[];
  groups: RenovationGroup[];
  payments: RenovationPayment[];
}

/** Every change goes through an action that revalidates the page, so new data arrives as props. */
export function RenovationsClient({
  accounts,
  loans,
  repayments,
  tasks,
  groups,
  payments,
}: RenovationsClientProps) {
  const t = useTranslations("Renovations");
  const searchParams = useSearchParams();

  const activeTab = parseTab(searchParams.get("tab"));

  const setActiveTab = (tab: Tab) => {
    // Every tab is already loaded; a router navigation would fetch the page again.
    window.history.replaceState(null, "", `?tab=${tab}`);
    window.scrollTo(0, 0);
  };

  return (
    <PageLayout>
      <div className={styles.container}>
        <div className={styles.header}>
          <h1 className={styles.title}>{t("title")}</h1>
        </div>

        <div className={styles.tabs}>
          {TABS.map((tab) => (
            <button
              key={tab}
              className={`${styles.tab} ${activeTab === tab ? styles.active : ""}`}
              onClick={() => setActiveTab(tab)}
            >
              {t(`tabs.${tab}`)}
            </button>
          ))}
        </div>
        <BottomBar
          items={TABS.map((tab) => {
            const Icon = TAB_ICONS[tab];
            return {
              kind: "button",
              key: tab,
              // The full name does not fit in a bar with six sections.
              label: tab === "loans" ? t("tabsShort.loans") : t(`tabs.${tab}`),
              icon: <Icon size={24} />,
              isActive: tab === activeTab,
              onSelect: () => setActiveTab(tab),
            };
          })}
        />

        {activeTab === "summary" && (
          <SummaryTab accounts={accounts} tasks={tasks} groups={groups} payments={payments} />
        )}
        {activeTab === "groups" && <GroupsTab groups={groups} />}
        {activeTab === "tasks" && <TasksTab tasks={tasks} groups={groups} />}
        {activeTab === "budgets" && <BudgetTab accounts={accounts} />}
        {activeTab === "loans" && <MoneyBorrowedTab loans={loans} repayments={repayments} />}
        {activeTab === "payments" && <PaymentsTab payments={payments} tasks={tasks} />}
      </div>
    </PageLayout>
  );
}
