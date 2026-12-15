"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { deleteBankDataAction } from "@/app/actions/finances";
import { useRouter } from "@/i18n/routing";
import { useDangerConfirm } from "@/systemUI/components/DangerConfirm/DangerConfirmProvider";

import styles from "../page.module.css";

interface DeleteBankDataButtonProps {
  connectionId: string;
  bankName: string;
  accountCount: number;
  movementCount: number;
}

/** "Borrar datos": revokes the bank session and deletes everything stored. */
export function DeleteBankDataButton({
  connectionId,
  bankName,
  accountCount,
  movementCount,
}: DeleteBankDataButtonProps) {
  const t = useTranslations("Finances.detail.deleteData");
  const confirmDanger = useDangerConfirm();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    const confirmed = await confirmDanger({
      title: t("title", { bank: bankName }),
      description: t("description", {
        accounts: accountCount,
        movements: movementCount,
      }),
      consequences: [t("revokes")],
      irreversible: true,
      confirmLabel: t("confirm"),
      confirmationText: t("confirmationText", { bank: bankName }),
    });
    if (!confirmed) return;

    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("connectionId", connectionId);
      const result = await deleteBankDataAction(formData);
      if (!result.success) {
        setError(result.error);
        return;
      }
      router.replace("/finances");
    });
  }

  return (
    <div className={styles.deleteArea}>
      <button
        type="button"
        onClick={handleClick}
        disabled={isPending}
        className={styles.deleteButton}
      >
        {isPending ? t("deleting") : t("button")}
      </button>
      {error && (
        <p role="alert" className={styles.syncError} title={error}>
          {t("failed", { error })}
        </p>
      )}
    </div>
  );
}
