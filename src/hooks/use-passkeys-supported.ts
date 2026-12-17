import { useSyncExternalStore } from "react";

import { arePasskeysSupported } from "@/lib/passkeys";

const subscribeToNothing = () => () => {};

/** False on the server and while hydrating, so both render the same. */
export function usePasskeysSupported(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    arePasskeysSupported,
    () => false
  );
}
