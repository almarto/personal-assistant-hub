"use client";

import { useTranslations } from "next-intl";
import type { FormEvent } from "react";
import { useId, useState } from "react";

import { Button } from "@/systemUI/components/Button/Button";

import styles from "./passkeys.module.css";

interface PasswordStepProps {
  isBusy: boolean;
  onSubmit: (password: string) => void;
}

/** Adding a passkey needs a recent sign-in, so this asks for the password. */
export function PasswordStep({ isBusy, onSubmit }: PasswordStepProps) {
  const t = useTranslations("Passkeys");
  const tAuth = useTranslations("Auth");
  const id = useId();
  const [password, setPassword] = useState("");

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    onSubmit(password);
  }

  return (
    <form onSubmit={handleSubmit} className={styles.form}>
      <p className={styles.text}>{t("passwordNeeded")}</p>
      <label htmlFor={id} className={styles.label}>
        {tAuth("password")}
      </label>
      <input
        id={id}
        type="password"
        autoComplete="current-password"
        autoFocus
        required
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        className={styles.input}
      />
      <Button type="submit" isLoading={isBusy}>
        {t("continue")}
      </Button>
    </form>
  );
}
