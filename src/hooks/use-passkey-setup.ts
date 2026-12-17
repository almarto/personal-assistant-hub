import { useState } from "react";

import type { PasskeyStatus } from "@/lib/passkeys";
import { addPasskey, confirmPassword } from "@/lib/passkeys";

interface PasskeySetup {
  /** The last result, or null before trying or while trying again. */
  status: PasskeyStatus | null;
  isBusy: boolean;
  needsPassword: boolean;
  /** Both answer whether the passkey was added. */
  add: (name: string) => Promise<boolean>;
  submitPassword: (password: string) => Promise<boolean>;
}

/**
 * Adds a passkey. If the user signed in more than a day ago, it first needs
 * the password, and then adds the same passkey again.
 */
export function usePasskeySetup(username: string): PasskeySetup {
  const [status, setStatus] = useState<PasskeyStatus | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [needsPassword, setNeedsPassword] = useState(false);
  const [name, setName] = useState("");

  async function track(
    operation: () => Promise<PasskeyStatus>
  ): Promise<boolean> {
    setStatus(null);
    setIsBusy(true);
    const result = await operation();
    setIsBusy(false);
    setStatus(result);
    return result === "ok";
  }

  async function tryToAdd(newName: string): Promise<PasskeyStatus> {
    const result = await addPasskey(newName);
    setNeedsPassword(result === "password-required");
    return result;
  }

  return {
    status,
    isBusy,
    needsPassword,
    add: (newName) => {
      setName(newName);
      return track(() => tryToAdd(newName));
    },
    submitPassword: (password) =>
      track(async () => {
        const { status } = await confirmPassword(username, password);
        return status === "ok" ? tryToAdd(name) : status;
      }),
  };
}
