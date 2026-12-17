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

type FailedStatus = Exclude<PasskeyStatus, "ok">;

/** Who signed in, which may not be the user whose page is open. */
export type SignInResult =
  | { status: "ok"; userId: string }
  | { status: FailedStatus };

interface AuthError {
  /** Not every client error is typed with one. */
  code?: string;
  message?: string;
}

const STATUS_BY_CODE = new Map<string, FailedStatus>([
  ["AUTH_CANCELLED", "cancelled"],
  ["ERROR_CEREMONY_ABORTED", "cancelled"],
  // The browser gives the same answer for cancelling and for having no passkey.
  ["ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY", "cancelled"],
  ["SESSION_NOT_FRESH", "password-required"],
  ["PASSKEY_NOT_FOUND", "unknown-passkey"],
  ["ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED", "already-added"],
  ["INVALID_USERNAME_OR_PASSWORD", "wrong-password"],
]);

export function passkeyStatus(error: AuthError | null): FailedStatus {
  return STATUS_BY_CODE.get(error?.code ?? "") ?? "failed";
}

async function run<T>(
  operation: () => Promise<{ data: T | null; error: AuthError | null }>
): Promise<{ status: "ok"; data: T } | { status: FailedStatus }> {
  try {
    const { data, error } = await operation();
    if (!error && data !== null) return { status: "ok", data };
    const status = passkeyStatus(error);
    if (status === "failed") console.error("Passkey operation failed:", error);
    return { status };
  } catch (error) {
    console.error("Passkey operation failed:", error);
    return { status: "failed" };
  }
}

async function signIn(
  operation: () => Promise<{
    data: { user: { id: string } } | null;
    error: AuthError | null;
  }>
): Promise<SignInResult> {
  const result = await run(operation);
  if (result.status !== "ok") return result;
  return { status: "ok", userId: result.data.user.id };
}

export function arePasskeysSupported(): boolean {
  return "PublicKeyCredential" in window;
}

/** Asks for Face ID or a fingerprint and signs in with it. */
export function checkPasskey(): Promise<SignInResult> {
  return signIn(async () => {
    let wasSent = false;
    const result = await authClient.signIn.passkey({
      fetchOptions: {
        onRequest: () => {
          wasSent = true;
        },
      },
    });
    const error: AuthError | null = result.error;
    // The client also calls it cancelled when the passkey was given but the
    // server could not be reached.
    if (wasSent && error?.code === "AUTH_CANCELLED") {
      return { data: null, error: { message: "The connection was lost" } };
    }
    return { data: result.data, error };
  });
}

/** Answers `password-required` if the user signed in more than a day ago. */
export async function addPasskey(name: string): Promise<PasskeyStatus> {
  // See `nameFromContext`, which stores it as the name.
  const { status } = await run(() =>
    authClient.passkey.addPasskey({ context: name })
  );
  return status;
}

export async function removePasskey(id: string): Promise<PasskeyStatus> {
  const { status } = await run(() => authClient.passkey.deletePasskey({ id }));
  return status;
}

/** Signs in again, which also allows adding a passkey. */
export function confirmPassword(
  username: string,
  password: string
): Promise<SignInResult> {
  return signIn(() => authClient.signIn.username({ username, password }));
}
