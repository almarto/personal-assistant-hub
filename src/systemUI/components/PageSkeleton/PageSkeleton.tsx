import { useTranslations } from "next-intl";

import { HomeLink } from "@/systemUI/components/PageLayout/HomeLink";
import type { PageTheme } from "@/systemUI/components/PageLayout/PageLayout";
import layoutStyles from "@/systemUI/components/PageLayout/PageLayout.module.css";
import { Skeleton } from "@/systemUI/components/Skeleton/Skeleton";

import styles from "./PageSkeleton.module.css";

/** Loading screen for pages whose layout already shows the header. */
export function ContentSkeleton() {
  const t = useTranslations("Navigation");

  return (
    <div className={styles.content} role="status" aria-label={t("loading")}>
      <Skeleton className={styles.title} />
      <Skeleton className={styles.block} />
      <Skeleton className={styles.block} />
      <Skeleton className={styles.block} />
    </div>
  );
}

/**
 * Loading screen with its own header. It does not use `PageLayout`, which
 * checks the session and saves the last page: here the page is not open yet.
 */
export function PageSkeleton({ theme = "hub" }: { theme?: PageTheme }) {
  return (
    <div className={layoutStyles.container} data-theme={theme}>
      <header className={layoutStyles.header}>
        <HomeLink />
      </header>
      <main>
        <ContentSkeleton />
      </main>
    </div>
  );
}
