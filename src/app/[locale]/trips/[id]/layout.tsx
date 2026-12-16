import { notFound } from "next/navigation";

import { redirect } from "@/i18n/routing";
import type { TripAccessResult } from "@/lib/auth-guards";
import { requireTripAccess, TripAccessDeniedError } from "@/lib/auth-guards";
import { getSession } from "@/lib/session";
import { PageLayout } from "@/systemUI/components/PageLayout/PageLayout";

export default async function TripLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;

  let access: TripAccessResult;
  try {
    access = await requireTripAccess(id);
  } catch (error) {
    if (error instanceof TripAccessDeniedError) {
      // Signing in again would only lead back here.
      if (await getSession()) notFound();
      return redirect({
        href: { pathname: "/auth/signin", query: { callbackUrl: `/trips/${id}` } },
        locale,
      });
    }
    throw error;
  }

  return (
    <PageLayout
      theme="hub"
      requiresSession={false}
      hasAccount={access.type !== "guest"}
    >
      {children}
    </PageLayout>
  );
}
