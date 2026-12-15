"use client";

import { useTranslations } from "next-intl";
import type { FormEvent, MouseEvent, SyntheticEvent } from "react";
import { useEffect, useId, useRef, useState } from "react";

import type { DangerConfirmOptions } from "./confirmation";
import { isConfirmationMatch } from "./confirmation";
import styles from "./DangerConfirm.module.css";

interface DangerConfirmDialogProps {
  options: DangerConfirmOptions;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * A modal `<dialog>`: the browser keeps focus inside it and fires `cancel` on
 * Escape. It opens on mount and, on unmount, gives focus back to whatever had
 * it before (the button that asked for confirmation).
 */
export function DangerConfirmDialog({
  options,
  onCancel,
  onConfirm,
}: DangerConfirmDialogProps) {
  const t = useTranslations("DangerConfirm");
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [typed, setTyped] = useState("");

  const { title, description, consequences, irreversible, confirmationText } =
    options;
  const canConfirm = isConfirmationMatch(typed, confirmationText);
  const titleId = `${id}-title`;
  const inputId = `${id}-confirmation`;

  // Syncing with the imperative <dialog> API has no declarative alternative.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const trigger =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    dialog.showModal();
    // Cancel is the default action; with type-to-confirm, start in the input.
    (inputRef.current ?? cancelRef.current)?.focus();
    return () => {
      dialog.close();
      trigger?.focus();
    };
  }, []);

  function handleEscape(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();
    onCancel();
  }

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) onCancel();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (canConfirm) onConfirm();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className={
        irreversible ? `${styles.dialog} ${styles.irreversible}` : styles.dialog
      }
      onCancel={handleEscape}
      onClick={handleBackdropClick}
    >
      <form className={styles.form} onSubmit={handleSubmit}>
        <div className={styles.body}>
          <div className={styles.header}>
            <span className={styles.icon}>
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 7h16" />
                <path d="M10 11v6M14 11v6" />
                <path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" />
                <path d="M9 7V4h6v3" />
              </svg>
            </span>
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
          </div>

          {irreversible ? (
            <div className={styles.warning}>
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className={styles.warningIcon}
              >
                <path d="M12 3l10 18H2L12 3z" />
                <path d="M12 10v5M12 18h.01" />
              </svg>
              <p className={styles.warningText}>
                <strong>{t("irreversible")}</strong>
                {description ? ` ${description}` : null}
              </p>
            </div>
          ) : (
            description && <p className={styles.description}>{description}</p>
          )}

          {consequences && consequences.length > 0 && (
            <ul className={styles.consequences}>
              {consequences.map((consequence) => (
                <li key={consequence}>{consequence}</li>
              ))}
            </ul>
          )}

          {confirmationText !== undefined && (
            <div className={styles.field}>
              <label htmlFor={inputId} className={styles.label}>
                {t.rich("typeToConfirm", {
                  text: confirmationText,
                  code: (chunks) => (
                    <code className={styles.code}>{chunks}</code>
                  ),
                })}
              </label>
              <input
                ref={inputRef}
                id={inputId}
                type="text"
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                className={styles.input}
              />
            </div>
          )}
        </div>

        <div className={styles.actions}>
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className={styles.cancel}
          >
            {t("cancel")}
          </button>
          <button
            type="submit"
            disabled={!canConfirm}
            className={styles.confirm}
          >
            {options.confirmLabel ?? t("confirm")}
          </button>
        </div>
      </form>
    </dialog>
  );
}
