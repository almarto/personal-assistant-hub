import React from "react";

import Navigation from "@/systemUI/components/Navigation/Navigation";

import { HomeLink } from "./HomeLink";
import { LastPage } from "./LastPage";
import styles from "./PageLayout.module.css";
import { SessionGuard } from "./SessionGuard";

export type PageTheme =
  | "hub"
  | "baby"
  | "schedule"
  | "admin"
  | "profile"
  | "wellness"
  | "purchases"
  | "finances";

interface PageLayoutProps {
  children: React.ReactNode;
  headerContent?: React.ReactNode;
  /** False only on the hub home page, which shows a greeting instead. */
  showLogo?: boolean;
  /** False for pages that people without an account can open. */
  requiresSession?: boolean;
  theme?: PageTheme;
}

export const PageLayout = ({
  children,
  headerContent,
  showLogo = true,
  requiresSession = true,
  theme = "hub",
}: PageLayoutProps) => {
  return (
    <div className={styles.container} data-theme={theme}>
      {requiresSession && <SessionGuard />}
      <LastPage />
      <header className={styles.header}>
        {showLogo ? (
          <HomeLink />
        ) : (
          <div className={styles.headerContent}>{headerContent}</div>
        )}
        <Navigation showLogout={true} />
      </header>
      <main>{children}</main>
    </div>
  );
};
