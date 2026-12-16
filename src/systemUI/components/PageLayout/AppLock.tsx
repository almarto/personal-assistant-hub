"use client";

import { Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import type { FormEvent } from "react";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";

import { usePasskeyMessage } from "@/hooks/use-passkey-message";
import {
  HIDE_BEFORE_PAINT_SCRIPT,
  isAppLocked,
  onAppHidden,
  onAppShown,
  subscribeToAppLock,
  unlockApp,
  unlockAutomatically,
} from "@/lib/app-lock";
import { authClient } from "@/lib/auth-client";
import type { PasskeyStatus } from "@/lib/passkeys";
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

  useEffect(() => {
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
    };
  }, []);

  return (
    <>
      <InlineScript code={HIDE_BEFORE_PAINT_SCRIPT} />
      {isLocked && <LockScreen />}
    </>
  );
}

function LockScreen() {
  const t = useTranslations("AppLock");
  const tAuth = useTranslations("Auth");
  const passkeyMessage = usePasskeyMessage();
  const { data: session } = authClient.useSession();
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState<PasskeyStatus | null>(null);
  const [isPasswordShown, setIsPasswordShown] = useState(false);
  const [password, setPassword] = useState("");
  const [isCheckingPassword, setIsCheckingPassword] = useState(false);

  const username = session?.user.username;
  const message = passkeyMessage(status);

  // Syncing with the imperative <dialog> API has no declarative alternative.
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    unlockAutomatically(checkPasskey).then(setStatus);
    return () => dialog?.close();
  }, []);

  // Android's back gesture can close a dialog without asking first.
  function keepOpen() {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open && isAppLocked()) dialog.showModal();
  }

  async function handleUnlock() {
    setStatus(null);
    const result = await checkPasskey();
    if (result === "ok") unlockApp();
    else setStatus(result);
  }

  async function handlePassword(event: FormEvent) {
    event.preventDefault();
    if (!username) return;
    setStatus(null);
    setIsCheckingPassword(true);
    const result = await confirmPassword(username, password);
    setIsCheckingPassword(false);
    if (result === "ok") unlockApp();
    else setStatus(result);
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

        {/* Enabled during the automatic check, which iOS may never answer. */}
        <Button type="button" size="lg" onClick={handleUnlock}>
          {t("unlock")}
        </Button>

        {isPasswordShown ? (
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
