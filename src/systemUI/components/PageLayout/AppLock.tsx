"use client";

import { Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import type { FormEvent } from "react";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";

import { usePasskeyMessage } from "@/hooks/use-passkey-message";
import {
  attachLockScreen,
  HIDE_BEFORE_PAINT_SCRIPT,
  isAppLocked,
  onAppHidden,
  onAppShown,
  rememberPageUser,
  subscribeToAppLock,
  unlockAutomatically,
  unlockFor,
} from "@/lib/app-lock";
import { authClient } from "@/lib/auth-client";
import type { PasskeyStatus, SignInResult } from "@/lib/passkeys";
import { checkPasskey, confirmPassword } from "@/lib/passkeys";
import { logOut } from "@/lib/session-end";

import { Button } from "../Button/Button";
import styles from "./AppLock.module.css";
import { InlineScript } from "./InlineScript";

/** Locks the installed app on a phone, if its user turned that on. */
export function AppLock() {
  const isLocked = useSyncExternalStore(
    subscribeToAppLock,
    isAppLocked,
    () => false
  );
  const { data: session } = authClient.useSession();
  const userId = session?.user.id;

  useEffect(() => {
    if (userId) rememberPageUser(userId);
  }, [userId]);

  useEffect(() => {
    const detachLockScreen = attachLockScreen();
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") onAppHidden(Date.now());
      else onAppShown(Date.now());
    };
    handleVisibilityChange();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    // Going back can restore a page from memory, as it was when left: hidden.
    window.addEventListener("pageshow", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pageshow", handleVisibilityChange);
      detachLockScreen();
    };
  }, []);

  return (
    <>
      <InlineScript code={HIDE_BEFORE_PAINT_SCRIPT} />
      {isLocked && <LockScreen />}
    </>
  );
}

async function stopImpersonating(): Promise<boolean> {
  try {
    const { error } = await authClient.admin.stopImpersonating();
    if (error) console.error("Stopping the impersonation failed:", error);
    return !error;
  } catch (error) {
    console.error("Stopping the impersonation failed:", error);
    return false;
  }
}

function LockScreen() {
  const t = useTranslations("AppLock");
  const tAuth = useTranslations("Auth");
  const tNavigation = useTranslations("Navigation");
  const passkeyMessage = usePasskeyMessage();
  const { data: session, isPending } = authClient.useSession();
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState<PasskeyStatus | null>(null);
  const [isPasswordShown, setIsPasswordShown] = useState(false);
  const [password, setPassword] = useState("");
  const [isCheckingPassword, setIsCheckingPassword] = useState(false);

  const username = session?.user.username;
  // Neither the admin's passkey nor their password opens the other user's
  // session. Going back to their own leaves the app locked, but with a way in.
  const isImpersonating = !!session?.session.impersonatedBy;
  const message = passkeyMessage(status);

  // Syncing with the imperative <dialog> API has no declarative alternative.
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    if (isPending || isImpersonating) return;
    unlockAutomatically(checkPasskey).then(setStatus);
  }, [isPending, isImpersonating]);

  // Android's back gesture can close a dialog without asking first.
  function keepOpen() {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open && isAppLocked()) dialog.showModal();
  }

  function finish(result: SignInResult) {
    if (result.status === "ok") unlockFor(result.userId);
    else setStatus(result.status);
  }

  async function handleUnlock() {
    setStatus(null);
    finish(await checkPasskey());
  }

  async function handleStopImpersonating() {
    setStatus(null);
    const hasStopped = await stopImpersonating();
    // A full load, unlike the router, also drops the other user's pages.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    if (hasStopped) window.location.assign("/");
    else setStatus("failed");
  }

  async function handlePassword(event: FormEvent) {
    event.preventDefault();
    if (!username) return;
    setStatus(null);
    setIsCheckingPassword(true);
    const result = await confirmPassword(username, password);
    setIsCheckingPassword(false);
    finish(result);
  }

  return (
    <dialog
      ref={dialogRef}
      className={styles.screen}
      aria-labelledby={`${id}-title`}
      onCancel={(event) => event.preventDefault()}
      onClose={keepOpen}
    >
      <div className={styles.content}>
        <Lock size={40} aria-hidden className={styles.icon} />
        <h1 id={`${id}-title`} className={styles.title}>
          {t("title")}
        </h1>
        {message && (
          <p role="alert" className={styles.error}>
            {message}
          </p>
        )}

        {isImpersonating ? (
          <Button type="button" size="lg" onClick={handleStopImpersonating}>
            {tNavigation("stopImpersonating")}
          </Button>
        ) : (
          // Enabled during the automatic check, which iOS may never answer.
          <Button type="button" size="lg" onClick={handleUnlock}>
            {t("unlock")}
          </Button>
        )}

        {isImpersonating ? null : isPasswordShown ? (
          <form onSubmit={handlePassword} className={styles.form}>
            <label htmlFor={`${id}-password`} className={styles.label}>
              {tAuth("password")}
            </label>
            <input
              id={`${id}-password`}
              type="password"
              autoComplete="current-password"
              autoFocus
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={styles.input}
            />
            <Button
              type="submit"
              variant="outline"
              isLoading={isCheckingPassword}
              disabled={!username}
            >
              {t("usePassword")}
            </Button>
          </form>
        ) : (
          <Button
            type="button"
            variant="ghost"
            onClick={() => setIsPasswordShown(true)}
          >
            {t("usePassword")}
          </Button>
        )}

        <Button
          type="button"
          variant="ghost"
          onClick={() => logOut(() => authClient.signOut())}
        >
          {tAuth("logout")}
        </Button>
      </div>
    </dialog>
  );
}
