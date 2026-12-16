import React from "react";

import { Link } from "@/i18n/routing";
import Navigation from "@/systemUI/components/Navigation/Navigation";

import { LastPage } from "./LastPage";
import styles from "./PageLayout.module.css";
import { SessionGuard } from "./SessionGuard";

interface PageLayoutProps {
  children: React.ReactNode;
  headerContent?: React.ReactNode;
  showLogo?: boolean;
  /** False for pages that people without an account can open. */
  requiresSession?: boolean;
  theme?:
    | "hub"
    | "baby"
    | "schedule"
    | "admin"
    | "profile"
    | "wellness"
    | "purchases"
    | "finances";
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
          <Link href="/" className={styles.logo}>
            Personal Assistant Hub
          </Link>
        ) : (
          <div className={styles.headerContent}>{headerContent}</div>
        )}
        <Navigation showLogout={true} />
      </header>
      <main>{children}</main>
    </div>
  );
};
