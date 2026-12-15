/**
 * What a caller passes to `confirm()`. Every text is already translated by the
 * caller; the dialog only adds the shared labels (Cancel, the default confirm
 * label, the "can't be undone" warning and the type-to-confirm hint).
 */
export interface DangerConfirmOptions {
  title: string;
  description?: string;
  /** Shown as a bullet list under the description. */
  consequences?: readonly string[];
  /** Puts the description in a red "can't be undone" callout. */
  irreversible?: boolean;
  /** Defaults to the shared "Delete" label. */
  confirmLabel?: string;
  /**
   * When set, the user must type this exact text before the confirm button
   * is enabled. Use it for irreversible bulk deletions, not for single rows.
   */
  confirmationText?: string;
}

/** Leading and trailing spaces are forgiven; case and inner text are not. */
export function isConfirmationMatch(
  typed: string,
  confirmationText: string | undefined
): boolean {
  if (confirmationText === undefined) return true;
  return typed.trim() === confirmationText;
}
