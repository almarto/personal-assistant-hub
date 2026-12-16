import { authClient } from "@/lib/auth-client";

/** Everything the browser does with passkeys. No operation here throws. */

export type PasskeyStatus =
  | "ok"
  | "cancelled"
  | "password-required"
  | "unknown-passkey"
  | "already-added"
  | "wrong-password"
  | "failed";

interface AuthError {
  /** Not every client error is typed with one. */
  code?: string;
  message?: string;
}

const STATUS_BY_CODE = new Map<string, PasskeyStatus>([
  ["AUTH_CANCELLED", "cancelled"],
  ["ERROR_CEREMONY_ABORTED", "cancelled"],
  // The browser gives the same answer for cancelling and for having no passkey.
  ["ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY", "cancelled"],
  ["SESSION_NOT_FRESH", "password-required"],
  ["PASSKEY_NOT_FOUND", "unknown-passkey"],
  ["ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED", "already-added"],
  ["INVALID_USERNAME_OR_PASSWORD", "wrong-password"],
]);

export function passkeyStatus(error: AuthError | null): PasskeyStatus {
  if (!error) return "ok";
  return STATUS_BY_CODE.get(error.code ?? "") ?? "failed";
}

async function run(
  operation: () => Promise<{ error: AuthError | null }>
): Promise<PasskeyStatus> {
  try {
    const { error } = await operation();
    const status = passkeyStatus(error);
    if (status === "failed") console.error("Passkey operation failed:", error);
    return status;
  } catch (error) {
    console.error("Passkey operation failed:", error);
    return "failed";
  }
}

export function arePasskeysSupported(): boolean {
  return "PublicKeyCredential" in window;
}

/** Asks for Face ID or a fingerprint and signs in with it. */
export function checkPasskey(): Promise<PasskeyStatus> {
  return run(() => authClient.signIn.passkey());
}

/** Answers `password-required` if the user signed in more than a day ago. */
export function addPasskey(name: string): Promise<PasskeyStatus> {
  return run(() => authClient.passkey.addPasskey({ name }));
}

export function removePasskey(id: string): Promise<PasskeyStatus> {
  return run(() => authClient.passkey.deletePasskey({ id }));
}

/** Signs in again, which also allows adding a passkey. */
export function confirmPassword(
  username: string,
  password: string
): Promise<PasskeyStatus> {
  return run(() => authClient.signIn.username({ username, password }));
}
