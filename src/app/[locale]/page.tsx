import { Activity, Boxes, Calendar, Car, Hammer, Landmark, ReceiptEuro, Salad, Users } from "lucide-react";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";

import { redirect } from "@/i18n/routing";
import { Link } from "@/i18n/routing";
import { getUserAppRoles } from "@/lib/services/user-roles";
import { getFamilyIdForUser } from "@/lib/services/wellness/families";
import { getSession } from "@/lib/session";
import { guestTripIds } from "@/lib/trip-guest-cookie";
import { APP_ROLE, isAdmin as checkIsAdmin } from "@/lib/types/roles";
import { Button } from "@/systemUI/components/Button/Button";
import Navigation from "@/systemUI/components/Navigation/Navigation";
import { PageLayout } from "@/systemUI/components/PageLayout/PageLayout";

import styles from "./page.module.css";
import { ResumeGuestTrip } from "./ResumeGuestTrip";

export default async function HubHome({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const session = await getSession();

  const t = await getTranslations("HomePage");
  const launcherT = await getTranslations("Launcher");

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
  const appRoles = await getUserAppRoles(session.user.id);
  const hasTripPlannerAccess = isAdmin || appRoles.includes(APP_ROLE.TRIP_PLANNER);
  const hasPurchasesAccess = isAdmin || appRoles.includes(APP_ROLE.PURCHASES);
  const hasFinancesAccess = isAdmin || appRoles.includes(APP_ROLE.FINANCES);
  const isTripPlannerOnly =
    !isAdmin && appRoles.length === 1 && appRoles[0] === APP_ROLE.TRIP_PLANNER;
  const wellnessFamilyId = await getFamilyIdForUser(session.user.id);

  if (isTripPlannerOnly) {
    return redirect({ href: "/trip-planner", locale });
  }

  return (
    <PageLayout
      showLogo={false}
      headerContent={
        <h1 className={styles.welcome}>
          {t("welcome", { name: session.user.name })}
        </h1>
      }
    >
      <div className={styles.sectionHeader}>
        <h2 className={styles.sectionTitle}>{t("apps")}</h2>
      </div>

      <div className={styles.appGrid}>
        <div className={styles.appCard}>
          <Link href="/baby" className={styles.appCardLink}>
            <div className={styles.iconWrapper}>
              <Activity size={28} />
            </div>
            <h3 className={styles.appTitle}>
              {launcherT("babyTracker.title")}
            </h3>
            <p className={styles.appDescription}>
              {launcherT("babyTracker.description")}
            </p>
          </Link>
        </div>

        <div className={styles.appCard}>
          <Link href="/schedule" className={styles.appCardLink}>
            <div className={styles.iconWrapper}>
              <Calendar size={28} />
            </div>
            <h3 className={styles.appTitle}>{launcherT("schedule.title")}</h3>
            <p className={styles.appDescription}>
              {launcherT("schedule.description")}
            </p>
          </Link>
        </div>

        <div className={styles.appCard}>
          <Link href="/inventory" className={styles.appCardLink}>
            <div className={styles.iconWrapper}>
              <Boxes size={28} />
            </div>
            <h3 className={styles.appTitle}>{launcherT("inventory.title")}</h3>
            <p className={styles.appDescription}>
              {launcherT("inventory.description")}
            </p>
          </Link>
        </div>

        <div className={styles.appCard}>
          <Link href="/renovations" className={styles.appCardLink}>
            <div className={styles.iconWrapper}>
              <Hammer size={28} />
            </div>
            <h3 className={styles.appTitle}>{launcherT("renovations.title")}</h3>
            <p className={styles.appDescription}>
              {launcherT("renovations.description")}
            </p>
          </Link>
        </div>

        <div className={styles.appCard}>
          <Link href="/commute" className={styles.appCardLink}>
            <div className={styles.iconWrapper}>
              <Car size={28} />
            </div>
            <h3 className={styles.appTitle}>{launcherT("commute.title")}</h3>
            <p className={styles.appDescription}>
              {launcherT("commute.description")}
            </p>
          </Link>
        </div>

        {wellnessFamilyId && (
          <div className={styles.appCard}>
            <Link href="/wellness" className={styles.appCardLink}>
              <div className={styles.iconWrapper}>
                <Salad size={28} />
              </div>
              <h3 className={styles.appTitle}>{launcherT("wellness.title")}</h3>
              <p className={styles.appDescription}>
                {launcherT("wellness.description")}
              </p>
            </Link>
          </div>
        )}

        {hasPurchasesAccess && (
          <div className={styles.appCard}>
            <Link href="/purchases" className={styles.appCardLink}>
              <div className={styles.iconWrapper}>
                <ReceiptEuro size={28} />
              </div>
              <h3 className={styles.appTitle}>
                {launcherT("purchases.title")}
              </h3>
              <p className={styles.appDescription}>
                {launcherT("purchases.description")}
              </p>
            </Link>
          </div>
        )}

        {hasTripPlannerAccess && (
          <div className={styles.appCard}>
            <Link href="/trip-planner" className={styles.appCardLink}>
              <div className={styles.iconWrapper}>
                <Users size={28} />
              </div>
              <h3 className={styles.appTitle}>
                {launcherT("tripPlanner.title")}
              </h3>
              <p className={styles.appDescription}>
                {launcherT("tripPlanner.description")}
              </p>
            </Link>
          </div>
        )}

        {hasFinancesAccess && (
          <div className={styles.appCard}>
            <Link href="/finances" className={styles.appCardLink}>
              <div className={styles.iconWrapper}>
                <Landmark size={28} />
              </div>
              <h3 className={styles.appTitle}>
                {launcherT("finances.title")}
              </h3>
              <p className={styles.appDescription}>
                {launcherT("finances.description")}
              </p>
            </Link>
          </div>
        )}
      </div>
    </PageLayout>
  );
}
