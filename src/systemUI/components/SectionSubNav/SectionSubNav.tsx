"use client";

import type { ReactNode } from "react";

import { Link, usePathname } from "@/i18n/routing";
import { BottomBar } from "@/systemUI/components/BottomBar/BottomBar";

import styles from "./SectionSubNav.module.css";

export interface SectionSubNavTab {
  label: string;
  href: string;
  icon: ReactNode;
}

/** The sections of an app: tabs at the top, or a bottom bar on phones. */
export function SectionSubNav({ tabs }: { tabs: SectionSubNavTab[] }) {
  const pathname = usePathname();
  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      <nav className={styles.tabs}>
        {tabs.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            className={styles.tab}
            data-active={isActive(tab.href)}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      <BottomBar
        items={tabs.map(({ href, label, icon }) => ({
          kind: "link",
          key: href,
          href,
          label,
          icon,
          isActive: isActive(href),
        }))}
      />
    </>
  );
}
