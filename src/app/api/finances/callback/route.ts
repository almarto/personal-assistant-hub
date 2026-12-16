import { NextResponse } from "next/server";

import { routing } from "@/i18n/routing";
import { requireFinances } from "@/lib/auth-guards";
import type { StoredAccount } from "@/lib/services/finances/accounts";
import type { BankingClient } from "@/lib/services/finances/client";
import { createBankingClient } from "@/lib/services/finances/client";
import { getEnableBankingConfig } from "@/lib/services/finances/config";
import { recordSyncResult } from "@/lib/services/finances/connections";
import { saveBankSession } from "@/lib/services/finances/session-accounts";
import { syncConnection } from "@/lib/services/finances/sync";

const FINANCES_PATH = `/${routing.defaultLocale}/finances`;

function redirectTo(request: Request, path: string) {
  return NextResponse.redirect(new URL(path, request.url));
}

function redirectToFinances(request: Request, error?: string) {
  const query = error ? `?error=${encodeURIComponent(error)}` : "";
  return redirectTo(request, `${FINANCES_PATH}${query}`);
}

/**
 * Imports the movements. A failure here does not undo the connection: the
 * detail page shows the error, and the scheduled sync tries again.
 */
async function importInitialData(
  client: BankingClient,
  connectionId: string,
  accounts: StoredAccount[]
): Promise<void> {
  try {
    const result = await syncConnection({
      client,
      connectionId,
      accounts,
      now: new Date(),
    });
    if (!result.ok) {
      console.error("Initial bank import failed:", result.error);
    }
  } catch (error) {
    console.error("Initial bank import failed:", error);
    const message = error instanceof Error ? error.message : String(error);
    try {
      await recordSyncResult(connectionId, { at: new Date(), error: message });
    } catch (recordError) {
      console.error("Recording the import failure failed:", recordError);
    }
  }
}

/** Ends a session that was not stored, so that it does not stay open unused. */
async function revokeUnusedSession(
  client: BankingClient,
  sessionId: string
): Promise<void> {
  const revoked = await client.deleteSession(sessionId);
  if (!revoked.ok) {
    console.error("Revoking an unused session failed:", revoked.error.message);
  }
}

export async function GET(request: Request) {
  let userId: string;
  try {
    const session = await requireFinances();
    userId = session.user.id;
  } catch {
    return redirectTo(request, `/${routing.defaultLocale}`);
  }

  const params = new URL(request.url).searchParams;
  const bankError = params.get("error");
  if (bankError) {
    return redirectToFinances(request, bankError);
  }

  const code = params.get("code");
  const state = params.get("state");
  if (!code || !state) {
    return redirectToFinances(request, "invalid_request");
  }

  try {
    const client = createBankingClient(getEnableBankingConfig());
    const session = await client.createSession(code);
    if (!session.ok) {
      console.error("Bank session creation failed:", session.error.message);
      return redirectToFinances(request, "session_failed");
    }

    const { sessionId, validUntil, accounts } = session.value;
    let saved: Awaited<ReturnType<typeof saveBankSession>>;
    try {
      saved = await saveBankSession({
        userId,
        state,
        sessionId,
        validUntil,
        accounts,
      });
    } catch (error) {
      await revokeUnusedSession(client, sessionId);
      throw error;
    }
    // The state match is the gate: without it the session is not stored.
    if (!saved) {
      await revokeUnusedSession(client, sessionId);
      return redirectToFinances(request, "invalid_state");
    }

    await importInitialData(client, saved.connectionId, saved.accounts);
    return redirectTo(request, `${FINANCES_PATH}/${saved.connectionId}`);
  } catch (error) {
    console.error("Bank callback failed:", error);
    return redirectToFinances(request, "session_failed");
  }
}
