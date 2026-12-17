import React from "react";

import Navigation from "@/systemUI/components/Navigation/Navigation";

import { AppLock } from "./AppLock";
import { HomeLink } from "./HomeLink";
import { LastPage } from "./LastPage";
import styles from "./PageLayout.module.css";
import { PasskeyPrompt } from "./PasskeyPrompt";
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
  /** False only for a trip guest, who opens the page with the trip's token. */
  hasAccount?: boolean;
  theme?: PageTheme;
}

export const PageLayout = ({
  children,
  headerContent,
  showLogo = true,
  hasAccount = true,
  theme = "hub",
}: PageLayoutProps) => {
  return (
    <div className={styles.container} data-theme={theme}>
      {hasAccount && <AppLock />}
      {hasAccount && <SessionGuard />}
      <LastPage />
      {hasAccount && <PasskeyPrompt />}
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
