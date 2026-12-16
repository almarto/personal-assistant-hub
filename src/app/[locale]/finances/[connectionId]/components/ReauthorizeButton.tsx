"use client";

import { useTranslations } from "next-intl";
import { useFormStatus } from "react-dom";

import styles from "../page.module.css";

/** Submit button of the re-authorization form; disabled while it starts. */
export function ReauthorizeButton() {
  const t = useTranslations("Finances.detail");
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={styles.reauthorizeButton}
      disabled={pending}
    >
      {t("reauthorize")}
    </button>
  );
}
