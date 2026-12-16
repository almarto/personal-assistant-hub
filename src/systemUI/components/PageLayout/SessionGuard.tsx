"use client";

import { useEffect } from "react";

import { authClient } from "@/lib/auth-client";
import {
  goToSignIn,
  hasNoSession,
  isLoggingOut,
  isSessionGone,
} from "@/lib/session-end";

/**
 * Sends the user to sign in when their session has expired. `useSession`
 * checks it when a page opens and when the app returns to the foreground.
 */
export function SessionGuard() {
  const { data, error, isPending, isRefetching } = authClient.useSession();
  const looksSignedOut = 
    !isPending && !isRefetching && hasNoSession({ data, error });

  useEffect(() => {
    if (!looksSignedOut || isLoggingOut()) return;
    let isCurrent = true;

    // Right after signing in, `useSession` can still hold the old empty value.
    isSessionGone(() => authClient.getSession()).then((isGone) => {
      if (isGone && isCurrent) goToSignIn();
    });

    return () => {
      isCurrent = false;
    };
  }, [looksSignedOut]);

  return null;
}
