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
  /** False for pages that people without an account can open. */
  requiresSession?: boolean;
  /** Whether the visitor is signed in. Only matters if a session is optional. */
  hasAccount?: boolean;
  theme?: PageTheme;
}

export const PageLayout = ({
  children,
  headerContent,
  showLogo = true,
  requiresSession = true,
  hasAccount = requiresSession,
  theme = "hub",
}: PageLayoutProps) => {
  return (
    <div className={styles.container} data-theme={theme}>
      {hasAccount && <AppLock />}
      {requiresSession && <SessionGuard />}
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
