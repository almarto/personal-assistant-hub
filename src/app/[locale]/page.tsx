import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";

import { redirect } from "@/i18n/routing";
import { Link } from "@/i18n/routing";
import { availableCards } from "@/lib/hub/cards";
import { getHubLayout } from "@/lib/services/hub-layouts";
import { getUserAppRoles } from "@/lib/services/user-roles";
import { getFamilyIdForUser } from "@/lib/services/wellness/families";
import { getSession } from "@/lib/session";
import { guestTripIds } from "@/lib/trip-guest-cookie";
import { APP_ROLE, isAdmin as checkIsAdmin } from "@/lib/types/roles";
import { Button } from "@/systemUI/components/Button/Button";
import Navigation from "@/systemUI/components/Navigation/Navigation";
import { PageLayout } from "@/systemUI/components/PageLayout/PageLayout";

import { HubCards } from "./hub/HubCards";
import styles from "./page.module.css";
import { ResumeGuestTrip } from "./ResumeGuestTrip";

export default async function HubHome({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const session = await getSession();

  const t = await getTranslations("HomePage");

  if (!session) {
    const cookieNames = (await cookies()).getAll().map(({ name }) => name);

    return (
      <div className={styles.container}>
        <ResumeGuestTrip tripIds={guestTripIds(cookieNames)} />
        <header className={styles.landingHeader}>
          <Navigation />
        </header>
        <div className={styles.mainContent}>
          <div className={styles.hero}>
            <h1 className={styles.title}>{t("title")}</h1>
            <p className={styles.subtitle}>{t("subtitle")}</p>
            <div className={styles.actions}>
              <Link href="/auth/signin">
                <Button size="lg" className={styles.button}>
                  {t("login")}
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const { locale } = await params;
  const isAdmin = checkIsAdmin(session.user.role);
  const [appRoles, wellnessFamilyId] = await Promise.all([
    getUserAppRoles(session.user.id),
    getFamilyIdForUser(session.user.id),
  ]);
  const isTripPlannerOnly =
    !isAdmin && appRoles.length === 1 && appRoles[0] === APP_ROLE.TRIP_PLANNER;

  if (isTripPlannerOnly) {
    return redirect({ href: "/trip-planner", locale });
  }

  const available = availableCards({
    isAdmin,
    appRoles,
    hasWellnessFamily: Boolean(wellnessFamilyId),
  });
  const layout = await getHubLayout(session.user.id, available);

  return (
    <PageLayout
      showLogo={false}
      headerContent={
        <h1 className={styles.welcome}>
          {t("welcome", { name: session.user.name })}
        </h1>
      }
    >
      <HubCards initialLayout={layout} available={available} />
    </PageLayout>
  );
}
