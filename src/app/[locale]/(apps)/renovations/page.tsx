import { redirect } from "@/i18n/routing";
import {
  getRenovationAccounts,
  getRenovationGroups,
  getRenovationLoanRepayments,
  getRenovationLoans,
  getRenovationPayments,
  getRenovationTasks,
} from "@/lib/services/renovations";
import { getSession } from "@/lib/session";

import { RenovationsClient } from "./RenovationsClient";

export default async function RenovationsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await getSession();
  if (!session) {
    return redirect({
      href: { pathname: "/auth/signin", query: { callbackUrl: "/renovations" } },
      locale,
    });
  }

  const userId = session.user.id;
  const [accounts, loans, repayments, tasks, groups, payments] = await Promise.all([
    getRenovationAccounts(userId),
    getRenovationLoans(userId),
    getRenovationLoanRepayments(userId),
    getRenovationTasks(userId),
    getRenovationGroups(userId),
    getRenovationPayments(userId),
  ]);

  return (
    <RenovationsClient
      accounts={accounts}
      loans={loans}
      repayments={repayments}
      tasks={tasks}
      groups={groups}
      payments={payments}
    />
  );
}
