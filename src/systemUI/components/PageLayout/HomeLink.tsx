"use client";

import { House } from "lucide-react";
import { useTranslations } from "next-intl";

import { Link } from "@/i18n/routing";

import styles from "./PageLayout.module.css";

/** The way home in every app: the product name, or an icon on phones. */
export function HomeLink() {
  const t = useTranslations("Navigation");

  return (
    <Link href="/" className={styles.logo} aria-label={t("home")}>
      <House className={styles.logoIcon} size={24} aria-hidden="true" />
      <span className={styles.logoText}>Personal Assistant Hub</span>
    </Link>
  );
}
