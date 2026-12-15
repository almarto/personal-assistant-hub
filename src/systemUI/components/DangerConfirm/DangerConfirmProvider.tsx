"use client";

import type { ReactNode } from "react";
import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
} from "react";

import type { DangerConfirmOptions } from "./confirmation";
import { DangerConfirmDialog } from "./DangerConfirmDialog";

type ConfirmFn = (options: DangerConfirmOptions) => Promise<boolean>;

interface PendingConfirmation {
  key: number;
  options: DangerConfirmOptions;
  resolve: (confirmed: boolean) => void;
}

const DangerConfirmContext = createContext<ConfirmFn | null>(null);

/** Renders the confirmation dialog for every `useDangerConfirm()` below it. */
export function DangerConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<PendingConfirmation | null>(null);
  const nextKey = useRef(0);

  // Stable identity: consumers may call it from effects or pass it down.
  const confirm = useCallback<ConfirmFn>(
    (options) =>
      new Promise<boolean>((resolve) => {
        nextKey.current += 1;
        setPending({ key: nextKey.current, options, resolve });
      }),
    []
  );

  function settle(confirmed: boolean) {
    pending?.resolve(confirmed);
    setPending(null);
  }

  return (
    <DangerConfirmContext.Provider value={confirm}>
      {children}
      {pending && (
        <DangerConfirmDialog
          key={pending.key}
          options={pending.options}
          onCancel={() => settle(false)}
          onConfirm={() => settle(true)}
        />
      )}
    </DangerConfirmContext.Provider>
  );
}

/**
 * Asks the user to confirm a destructive action:
 * `if (!(await confirm({ title }))) return;`
 */
export function useDangerConfirm(): ConfirmFn {
  const confirm = useContext(DangerConfirmContext);
  if (!confirm) {
    throw new Error(
      "useDangerConfirm must be used inside DangerConfirmProvider"
    );
  }
  return confirm;
}
