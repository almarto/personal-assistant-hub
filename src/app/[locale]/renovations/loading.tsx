import { PageLayout } from "@/systemUI/components/PageLayout/PageLayout";
import { Skeleton } from "@/systemUI/components/Skeleton/Skeleton";

import styles from "./page.module.css";

export default function RenovationsLoading() {
  return (
    <PageLayout>
      <div className={styles.container}>
        <Skeleton style={{ width: 220, height: 32, marginBottom: "var(--spacing-md)" }} />
        <Skeleton style={{ width: "100%", height: 44, marginBottom: "var(--spacing-md)" }} />
        <Skeleton style={{ width: "100%", height: 240 }} />
      </div>
    </PageLayout>
  );
}
