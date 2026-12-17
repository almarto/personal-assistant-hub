"use client";

import { ScanFace } from "lucide-react";
import { useTranslations } from "next-intl";
import type { SyntheticEvent } from "react";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";

import shared from "@/components/passkeys/passkeys.module.css";
import { PasswordStep } from "@/components/passkeys/PasswordStep";
import { usePasskeyMessage } from "@/hooks/use-passkey-message";
import { usePasskeySetup } from "@/hooks/use-passkey-setup";
import { usePasskeysSupported } from "@/hooks/use-passkeys-supported";
import { usePathname } from "@/i18n/routing";
import {
  enableAppLock,
  isAppLockEnabled,
  isPhoneApp,
  isPromptAnswered,
  markPromptAnswered,
  subscribeToAppLock,
} from "@/lib/app-lock";
import { authClient } from "@/lib/auth-client";
import { thisDeviceName } from "@/lib/device-name";
import { LAUNCH_PATHS } from "@/lib/last-page";
import { shouldOfferPasskeys } from "@/lib/passkey-prompt";
import type { PasskeyStatus } from "@/lib/passkeys";
import { checkPasskey } from "@/lib/passkeys";

import { Button } from "../Button/Button";
import { Switch } from "../Switch/Switch";
import styles from "./PasskeyPrompt.module.css";

/** Offers Face ID or fingerprint once per device, where the app opens. */
export function PasskeyPrompt() {
  const path = usePathname();
  const isSupported = usePasskeysSupported();
  const isAnswered = useSyncExternalStore(
    subscribeToAppLock,
    isPromptAnswered,
    () => true
  );

  // Checked before mounting the rest, which asks the server for the passkeys.
  if (!isSupported || isAnswered || !LAUNCH_PATHS.includes(path)) return null;
  return <PasskeyOffer path={path} />;
}

function PasskeyOffer({ path }: { path: string }) {
  const { data: passkeys, error } = authClient.useListPasskeys();
  const { data: session } = authClient.useSession();
  // Adding a passkey changes the list, which must not close the dialog midway.
  const [isOpen, setIsOpen] = useState(false);

  const passkeyCount = error || !passkeys ? null : passkeys.length;
  const isOffered =
    !!session &&
    shouldOfferPasskeys({
      path,
      isSupported: true,
      isAnswered: false,
      isPhoneApp: isPhoneApp(),
      isLockEnabled: isAppLockEnabled(),
      passkeyCount,
      isImpersonating: !!session.session.impersonatedBy,
    });
  if (isOffered && !isOpen) setIsOpen(true);

  if (!isOpen) return null;
  return (
    <PasskeyDialog
      username={session?.user.username ?? ""}
      hasPasskeys={!!passkeyCount}
    />
  );
}

interface PasskeyDialogProps {
  username: string;
  hasPasskeys: boolean;
}

function PasskeyDialog({ username, hasPasskeys }: PasskeyDialogProps) {
  const t = useTranslations("PasskeyPrompt");
  const passkeyMessage = usePasskeyMessage();
  const setup = usePasskeySetup(username);
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [canLock] = useState(isPhoneApp);
  const [shouldLockApp, setShouldLockApp] = useState(true);
  const [checkStatus, setCheckStatus] = useState<PasskeyStatus | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [lastAction, setLastAction] = useState<"check" | "add">("check");

  const isBusy = isChecking || setup.isBusy;
  const message = passkeyMessage(
    lastAction === "add" ? setup.status : checkStatus
  );

  // Syncing with the imperative <dialog> API has no declarative alternative.
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  function handleEscape(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();
    markPromptAnswered();
  }

  // Answering the prompt closes it.
  function finish(isReady: boolean) {
    if (!isReady) return;
    if (canLock && shouldLockApp) enableAppLock();
    else markPromptAnswered();
  }

  async function handleAdd() {
    setLastAction("add");
    finish(await setup.add(thisDeviceName()));
  }

  async function handleTurnOn() {
    if (!hasPasskeys) return handleAdd();

    setLastAction("check");
    setCheckStatus(null);
    setIsChecking(true);
    const { status } = await checkPasskey();
    setIsChecking(false);
    setCheckStatus(status);
    finish(status === "ok");
  }

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={`${id}-title`}
      onCancel={handleEscape}
    >
      <div className={styles.content}>
        <ScanFace size={40} aria-hidden className={styles.icon} />
        <h2 id={`${id}-title`} className={styles.title}>
          {t("title")}
        </h2>
        {message && (
          <p role="alert" className={shared.error}>
            {message}
          </p>
        )}

        {setup.needsPassword ? (
          <PasswordStep
            isBusy={isBusy}
            onSubmit={async (password) =>
              finish(await setup.submitPassword(password))
            }
          />
        ) : (
          <>
            <p className={shared.text}>{t("description")}</p>
            {canLock && (
              <Switch
                label={t("lock")}
                checked={shouldLockApp}
                onChange={setShouldLockApp}
              />
            )}
            <Button type="button" isLoading={isBusy} onClick={handleTurnOn}>
              {t("turnOn")}
            </Button>
            {/* The passkey may be on another device that doesn't sync here. */}
            {checkStatus && checkStatus !== "ok" && (
              <Button
                type="button"
                variant="outline"
                disabled={isBusy}
                onClick={handleAdd}
              >
                {t("addHere")}
              </Button>
            )}
          </>
        )}
        <Button type="button" variant="ghost" onClick={markPromptAnswered}>
          {t("notNow")}
        </Button>
      </div>
    </dialog>
  );
}
