import { useTranslations } from "next-intl";

import type { PasskeyStatus } from "@/lib/passkeys";

const MESSAGE_KEYS = {
  ok: null,
  cancelled: null,
  "password-required": null,
  "unknown-passkey": "unknownPasskey",
  "already-added": "alreadyAdded",
  "wrong-password": "wrongPassword",
  failed: "failed",
} as const satisfies Record<PasskeyStatus, string | null>;

/** The text for a result, or null when there is nothing to explain. */
export function usePasskeyMessage(): (
  status: PasskeyStatus | null
) => string | null {
  const t = useTranslations("Passkeys");
  return (status) => {
    const key = status && MESSAGE_KEYS[status];
    return key ? t(key) : null;
  };
}
