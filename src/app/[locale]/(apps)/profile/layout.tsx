
import { redirect } from "@/i18n/routing";
import { getSession } from "@/lib/session";
import { PageLayout } from "@/systemUI/components/PageLayout/PageLayout";

export default async function ProfileLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const session = await getSession();

  const { locale } = await params;

  if (!session) {
    redirect({
      href: {
        pathname: "/auth/signin",
        query: {
          callbackUrl: "/profile",
        },
      },
      locale,
    });
  }

  return <PageLayout>{children}</PageLayout>;
}
