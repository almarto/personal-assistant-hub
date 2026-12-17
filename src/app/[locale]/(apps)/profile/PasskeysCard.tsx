"use client";

import { KeyRound, Trash2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import type { FormEvent } from "react";
import { useId, useState, useSyncExternalStore } from "react";

import shared from "@/components/passkeys/passkeys.module.css";
import { PasswordStep } from "@/components/passkeys/PasswordStep";
import { usePasskeyMessage } from "@/hooks/use-passkey-message";
import { usePasskeySetup } from "@/hooks/use-passkey-setup";
import { usePasskeysSupported } from "@/hooks/use-passkeys-supported";
import {
  disableAppLock,
  enableAppLock,
  isAppLockEnabled,
  isPhoneApp,
  subscribeToAppLock,
} from "@/lib/app-lock";
import { authClient } from "@/lib/auth-client";
import { thisDeviceName } from "@/lib/device-name";
import { checkPasskey, removePasskey } from "@/lib/passkeys";
import { Button } from "@/systemUI/components/Button/Button";
import { Card } from "@/systemUI/components/Card/Card";
import { useDangerConfirm } from "@/systemUI/components/DangerConfirm/DangerConfirmProvider";
import { Switch } from "@/systemUI/components/Switch/Switch";

import styles from "./PasskeysCard.module.css";

export function PasskeysCard({ username }: { username: string }) {
  const t = useTranslations("Passkeys");
  const isSupported = usePasskeysSupported();
  const { data: passkeys, error, isPending } = authClient.useListPasskeys();

  return (
    <Card className={styles.card}>
      <h3 className={styles.title}>{t("title")}</h3>
      {error && (
        <p role="alert" className={shared.error}>
          {t("listFailed")}
        </p>
      )}
      {!error && !isPending && !passkeys?.length && (
        <p className={shared.text}>{t("empty")}</p>
      )}
      <PasskeyList passkeys={passkeys ?? []} />
      {isSupported && <AddPasskey username={username} />}
      {isSupported && <LockSwitch hasPasskeys={!!passkeys?.length} />}
    </Card>
  );
}

interface PasskeyItem {
  id: string;
  name?: string;
  createdAt: Date;
}

function PasskeyList({ passkeys }: { passkeys: PasskeyItem[] }) {
  const t = useTranslations("Passkeys");
  const format = useFormatter();
  const confirm = useDangerConfirm();
  const [hasFailed, setHasFailed] = useState(false);

  async function handleRemove(id: string) {
    const isConfirmed = await confirm({
      title: t("removeTitle"),
      description: t("removeDescription"),
    });
    if (!isConfirmed) return;
    setHasFailed((await removePasskey(id)) !== "ok");
  }

  return (
    <>
      {hasFailed && (
        <p role="alert" className={shared.error}>
          {t("failed")}
        </p>
      )}
      <ul className={styles.list}>
        {passkeys.map(({ id, name, createdAt }) => {
          const label = name || t("unnamed");
          return (
            <li key={id} className={styles.item}>
              <KeyRound size={20} aria-hidden className={styles.icon} />
              <div className={styles.details}>
                <span className={styles.name}>{label}</span>
                <span className={styles.date}>
                  {format.dateTime(new Date(createdAt), { dateStyle: "medium" })}
                </span>
              </div>
              <button
                type="button"
                className={styles.remove}
                aria-label={t("remove", { name: label })}
                onClick={() => handleRemove(id)}
              >
                <Trash2 size={20} />
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function AddPasskey({ username }: { username: string }) {
  const t = useTranslations("Passkeys");
  const passkeyMessage = usePasskeyMessage();
  const { status, isBusy, needsPassword, add, submitPassword } =
    usePasskeySetup(username);
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");
  const message = passkeyMessage(status);

  function handleOpen() {
    setName(thisDeviceName());
    setIsOpen(true);
  }

  async function handleAdd(event: FormEvent) {
    event.preventDefault();
    if (await add(name)) setIsOpen(false);
  }

  async function handlePassword(password: string) {
    if (await submitPassword(password)) setIsOpen(false);
  }

  if (!isOpen) {
    return (
      <Button type="button" variant="outline" onClick={handleOpen}>
        {t("add")}
      </Button>
    );
  }

  return (
    <>
      {message && (
        <p role="alert" className={shared.error}>
          {message}
        </p>
      )}
      {needsPassword ? (
        <PasswordStep isBusy={isBusy} onSubmit={handlePassword} />
      ) : (
        <form onSubmit={handleAdd} className={shared.form}>
          <label htmlFor={id} className={shared.label}>
            {t("name")}
          </label>
          <input
            id={id}
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={shared.input}
          />
          <Button type="submit" isLoading={isBusy}>
            {t("continue")}
          </Button>
        </form>
      )}
    </>
  );
}

function LockSwitch({ hasPasskeys }: { hasPasskeys: boolean }) {
  const t = useTranslations("Passkeys");
  const isEnabled = useSyncExternalStore(
    subscribeToAppLock,
    isAppLockEnabled,
    () => false
  );
  const [isChecking, setIsChecking] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  if (!isPhoneApp()) return null;

  async function handleChange(shouldEnable: boolean) {
    setHasFailed(false);
    if (!shouldEnable) {
      disableAppLock();
      return;
    }
    // Proves that this phone can unlock the app before it can lock.
    setIsChecking(true);
    const { status } = await checkPasskey();
    setIsChecking(false);
    if (status === "ok") enableAppLock();
    else setHasFailed(true);
  }

  return (
    <div className={styles.lock}>
      {hasFailed && (
        <p role="alert" className={shared.error}>
          {t("lockCheckFailed")}
        </p>
      )}
      <Switch
        label={t("lock")}
        help={hasPasskeys || isEnabled ? t("lockHelp") : t("lockNeedsPasskey")}
        checked={isEnabled}
        disabled={isChecking || (!hasPasskeys && !isEnabled)}
        onChange={handleChange}
      />
    </div>
  );
}
