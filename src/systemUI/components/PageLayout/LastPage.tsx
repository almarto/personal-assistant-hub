"use client";

import { useEffect } from "react";

import { usePathname, useRouter } from "@/i18n/routing";
import { saveLastPage, takePathToResume } from "@/lib/last-page";

const INSTALLED_QUERY = "(display-mode: standalone)";

/** Remembers the current page and reopens it when the installed app starts. */
export function LastPage() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const isInstalled = window.matchMedia(INSTALLED_QUERY).matches;
    const path = takePathToResume(pathname, isInstalled, Date.now());
    if (path) {
      router.replace(path);
      return;
    }

    saveLastPage(pathname, Date.now());

    // Leaving the app is the last moment it was used.
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        saveLastPage(pathname, Date.now());
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [pathname, router]);

  return null;
}
