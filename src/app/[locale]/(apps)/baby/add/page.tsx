
import { redirect } from "@/i18n/routing";
import { getSession } from "@/lib/session";
import { PageLayout } from "@/systemUI/components/PageLayout/PageLayout";

import AddBabyForm from "./AddBabyForm";

export default async function AddBaby({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await getSession();

  if (!session) {
    return redirect({
      href: {
        pathname: "/auth/signin",
        query: {
          callbackUrl: "/baby/add",
        },
      },
      locale,
    });
  }

  return (
    <PageLayout theme="baby">
      <AddBabyForm />
    </PageLayout>
  );
}
