
import { redirect } from "@/i18n/routing";
import { userHasAppRole } from "@/lib/services/user-roles";
import { getSession } from "@/lib/session";
import { APP_ROLE } from "@/lib/types/roles";
import { PageLayout } from "@/systemUI/components/PageLayout/PageLayout";

export default async function PurchasesLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const session = await getSession();

  const { locale } = await params;

  if (!session) {
    return redirect({
      href: {
        pathname: "/auth/signin",
        query: {
          callbackUrl: "/purchases",
        },
      },
      locale,
    });
  }

  const hasAccess = await userHasAppRole(
    session.user.id,
    session.user.role,
    APP_ROLE.PURCHASES
  );

  if (!hasAccess) {
    return redirect({ href: "/", locale });
  }

  return <PageLayout theme="purchases">{children}</PageLayout>;
}
