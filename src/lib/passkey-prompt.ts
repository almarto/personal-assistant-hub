import { LAUNCH_PATHS } from "./last-page";

interface PromptState {
  path: string;
  isSupported: boolean;
  isAnswered: boolean;
  isPhoneApp: boolean;
  isLockEnabled: boolean;
  /** Null while loading or if the list could not be read. */
  passkeyCount: number | null;
  /** An admin acting as this user, whose passkey it would not be. */
  isImpersonating: boolean;
}

/**
 * Whether to offer passkeys now. Only where the app opens, so that it never
 * interrupts a task. On a phone it also offers the lock, so a passkey made on
 * another device doesn't stop it.
 */
export function shouldOfferPasskeys(state: PromptState): boolean {
  const { path, isSupported, isAnswered, isPhoneApp, isLockEnabled } = state;
  const { passkeyCount, isImpersonating } = state;
  if (!isSupported || isAnswered || isImpersonating) return false;
  if (passkeyCount === null) return false;
  if (!LAUNCH_PATHS.includes(path)) return false;
  return isPhoneApp ? !isLockEnabled : passkeyCount === 0;
}
