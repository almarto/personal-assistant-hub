import { Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { BabyAgeBadge } from "@/components/BabyAgeBadge";
import { DateDisplay } from "@/components/DateDisplay";
import { Link, redirect } from "@/i18n/routing";
import { getBabies } from "@/lib/services/babies";
import { getSession } from "@/lib/session";
import { Button } from "@/systemUI/components/Button/Button";
import { Card } from "@/systemUI/components/Card/Card";
import { PageLayout } from "@/systemUI/components/PageLayout/PageLayout";

import styles from "./page.module.css";

export default async function BabyTrackerPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await getSession();

  const t = await getTranslations("HomePage");

  if (!session) {
    return redirect({
      href: { pathname: "/auth/signin", query: { callbackUrl: "/baby" } },
      locale,
    });
  }

  const babies = await getBabies(session.user.id);

  return (
    <PageLayout theme="baby">
      <div className={styles.grid}>
        {babies.length === 0 ? (
          <Card className={styles.emptyCard}>
            <h1 className={styles.cardTitle}>{t("yourBabies")}</h1>
            <p className={styles.cardText}>{t("noBabies")}</p>
            <Link href="/baby/add">
              <Button leftIcon={<Plus size={20} />}>{t("addBaby")}</Button>
            </Link>
          </Card>
        ) : (
          <>
            <div className={styles.sectionHeader}>
              <h1 className={styles.sectionTitle}>{t("yourBabies")}</h1>
              <Link href="/baby/add">
                <Button size="sm" leftIcon={<Plus size={16} />}>
                  {t("addBaby")}
                </Button>
              </Link>
            </div>
            {babies.map((baby) => (
              <Card key={baby.id} className={styles.babyCard}>
                <Link
                  href={`/baby/${baby.id}`}
                  className={styles.cardContentLink}
                >
                  <div className={styles.cardMainRow}>
                    <div className={styles.cardInfoGroup}>
                      <h2 className={styles.babyName}>{baby.name}</h2>
                      <DateDisplay
                        date={baby.birth_date}
                        variant="text"
                        className={styles.babyInfo}
                      />
                    </div>
                    <BabyAgeBadge birthDate={baby.birth_date} />
                  </div>
                </Link>
              </Card>
            ))}
          </>
        )}
      </div>
    </PageLayout>
  );
}
