"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Link } from "@/i18n/routing";

import styles from "./BottomBar.module.css";

interface BottomBarItemBase {
  key: string;
  label: string;
  /** An element, so that Server Components can pass it. */
  icon: ReactNode;
  isActive: boolean;
}

export type BottomBarItem = BottomBarItemBase &
  ({ kind: "link"; href: string } | { kind: "button"; onSelect: () => void });

/**
 * The sections of an app, at the bottom of the screen on phones. Every app
 * split into tabs shows this; `PageLayout` leaves space for it.
 */
export function BottomBar({ items }: { items: BottomBarItem[] }) {
  const t = useTranslations("Navigation");

  return (
    <nav className={styles.bar} aria-label={t("sections")} data-bottom-bar>
      {items.map((item) => {
        const content = (
          <>
            <span className={styles.icon} aria-hidden="true">
              {item.icon}
            </span>
            <span className={styles.label}>{item.label}</span>
          </>
        );
        const current = item.isActive ? "page" : undefined;

        return item.kind === "link" ? (
          <Link
            key={item.key}
            href={item.href}
            className={styles.item}
            aria-current={current}
          >
            {content}
          </Link>
        ) : (
          <button
            key={item.key}
            type="button"
            className={styles.item}
            aria-current={current}
            onClick={item.onSelect}
          >
            {content}
          </button>
        );
      })}
    </nav>
  );
}
