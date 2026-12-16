import { useLocale, useTranslations } from "next-intl";

import { Link } from "@/i18n/routing";

import { capitalize, formatMonth } from "../../format";
import styles from "../page.module.css";

interface MonthSwitcherProps {
  /** `YYYY-MM`, newest first. */
  months: string[];
  selectedMonth: string | null;
  hrefFor: (month: string) => string;
  onNavigate: (month: string) => void;
}

function Arrow({ direction }: { direction: "previous" | "next" }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={direction === "previous" ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
    </svg>
  );
}

/** Moves only between months that have stored movements. */
export function MonthSwitcher({
  months,
  selectedMonth,
  hrefFor,
  onNavigate,
}: MonthSwitcherProps) {
  const t = useTranslations("Finances.detail");
  const locale = useLocale();
  if (!selectedMonth) return null;
  const index = months.indexOf(selectedMonth);
  const older = index >= 0 ? months[index + 1] : undefined;
  const newer = index > 0 ? months[index - 1] : undefined;

  return (
    <div className={styles.monthSwitcher}>
      {older ? (
        <Link
          href={hrefFor(older)}
          onNavigate={() => onNavigate(older)}
          aria-label={t("previousMonth")}
          className={styles.monthArrow}
          scroll={false}
        >
          <Arrow direction="previous" />
        </Link>
      ) : (
        <span
          aria-hidden="true"
          className={`${styles.monthArrow} ${styles.monthArrowDisabled}`}
        >
          <Arrow direction="previous" />
        </span>
      )}
      <span className={styles.monthLabel}>
        {capitalize(formatMonth(selectedMonth, locale), locale)}
      </span>
      {newer ? (
        <Link
          href={hrefFor(newer)}
          onNavigate={() => onNavigate(newer)}
          aria-label={t("nextMonth")}
          className={styles.monthArrow}
          scroll={false}
        >
          <Arrow direction="next" />
        </Link>
      ) : (
        <span
          aria-hidden="true"
          className={`${styles.monthArrow} ${styles.monthArrowDisabled}`}
        >
          <Arrow direction="next" />
        </span>
      )}
    </div>
  );
}
