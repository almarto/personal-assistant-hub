"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireFinances } from "@/lib/auth-guards";
import type { BankingClient } from "@/lib/services/finances/client";
import { createBankingClient } from "@/lib/services/finances/client";
import { getEnableBankingConfig } from "@/lib/services/finances/config";
import {
  createPendingConnection,
  deleteConnection,
  discardConnection,
  findConnectionForUser,
  listReplacedSessionIds,
  setReauthorizationState,
} from "@/lib/services/finances/connections";
import { computeValidUntil } from "@/lib/services/finances/consent";
import type { Aspsp, PsuType, Result } from "@/lib/services/finances/types";
import { PSU_TYPE } from "@/lib/services/finances/types";

type ActionFailure = { success: false; error: string };
type ActionResult = { success: true } | ActionFailure;

const NOT_FOUND = "Connection not found";
const OVERVIEW_PATH = "/[locale]/finances";

function failure(error: string): ActionFailure {
  return { success: false, error };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong";
}

function isCountryCode(value: string): boolean {
  return /^[A-Z]{2}$/.test(value);
}

function isPsuType(value: string): value is PsuType {
  return (Object.values(PSU_TYPE) as string[]).includes(value);
}

interface AuthorizationRequest {
  userId: string;
  aspspName: string;
  aspspCountry: string;
  psuType: PsuType;
}

async function findAspsp(
  client: BankingClient,
  bank: { aspspName: string; aspspCountry: string }
): Promise<Result<Aspsp>> {
  const aspsps = await client.listAspsps(bank.aspspCountry);
  if (!aspsps.ok) return aspsps;
  const aspsp = aspsps.value.find(
    (candidate) => candidate.name === bank.aspspName
  );
  if (!aspsp) {
    return {
      ok: false,
      error: { kind: "http", status: 404, message: "Bank not found" },
    };
  }
  return { ok: true, value: aspsp };
}

/** Asks Enable Banking for the bank's authorization URL. */
function requestAuthorization(
  client: BankingClient,
  aspsp: Aspsp,
  psuType: PsuType,
  state: string
): Promise<Result<{ url: string }>> {
  return client.startAuthorization({
    aspsp: { name: aspsp.name, country: aspsp.country },
    psuType,
    state,
    validUntil: computeValidUntil(
      aspsp.maximumConsentValiditySeconds,
      new Date()
    ),
  });
}

/**
 * Looks the bank up, stores a pending attempt and returns the bank's
 * authorization URL. A failed start hides the attempt again.
 */
async function beginAuthorization(
  request: AuthorizationRequest
): Promise<Result<string>> {
  const client = createBankingClient(getEnableBankingConfig());

  const found = await findAspsp(client, request);
  if (!found.ok) return found;
  const aspsp = found.value;

  const { id, state } = await createPendingConnection({
    userId: request.userId,
    aspspName: aspsp.name,
    aspspCountry: aspsp.country,
    aspspLogo: aspsp.logo,
    psuType: request.psuType,
  });
  const authorization = await requestAuthorization(
    client,
    aspsp,
    request.psuType,
    state
  );
  if (!authorization.ok) {
    await discardConnection(request.userId, id);
    return authorization;
  }
  return { ok: true, value: authorization.value.url };
}

/** Starts the bank authorization and redirects the browser to the bank. */
export async function startConnectionAction(
  formData: FormData
): Promise<ActionFailure> {
  const aspspCountry = String(formData.get("aspspCountry") ?? "");
  const aspspName = String(formData.get("aspspName") ?? "").trim();
  const psuType = String(formData.get("psuType") ?? "");

  if (!isCountryCode(aspspCountry) || !isPsuType(psuType) || !aspspName) {
    return failure("Invalid bank, country or account type");
  }

  let authorizationUrl: string;
  try {
    const session = await requireFinances();
    const started = await beginAuthorization({
      userId: session.user.id,
      aspspName,
      aspspCountry,
      psuType,
    });
    if (!started.ok) return failure(started.error.message);
    authorizationUrl = started.value;
  } catch (error) {
    console.error("Starting bank connection failed:", error);
    return failure(errorMessage(error));
  }

  // redirect() throws, so it must stay outside the try/catch above.
  redirect(authorizationUrl);
}

/** Starts a fresh attempt for the same bank and type, hiding the old one. */
export async function retryConnectionAction(
  formData: FormData
): Promise<ActionFailure> {
  const connectionId = String(formData.get("connectionId") ?? "");

  let authorizationUrl: string;
  try {
    const session = await requireFinances();
    const connection = await findConnectionForUser(
      session.user.id,
      connectionId
    );
    if (!connection || connection.status !== "pending") {
      return failure(NOT_FOUND);
    }

    const started = await beginAuthorization({
      userId: session.user.id,
      aspspName: connection.aspspName,
      aspspCountry: connection.aspspCountry,
      psuType: connection.psuType,
    });
    if (!started.ok) return failure(started.error.message);
    await discardConnection(session.user.id, connection.id);
    authorizationUrl = started.value;
  } catch (error) {
    console.error("Retrying bank connection failed:", error);
    return failure(errorMessage(error));
  }

  redirect(authorizationUrl);
}

/**
 * Renews the consent of a connected bank. The new session replaces the old one
 * on the same connection, and only once the bank has authorized it.
 */
export async function reauthorizeConnectionAction(
  formData: FormData
): Promise<ActionFailure> {
  const connectionId = String(formData.get("connectionId") ?? "");

  let authorizationUrl: string;
  try {
    const session = await requireFinances();
    const connection = await findConnectionForUser(
      session.user.id,
      connectionId
    );
    if (!connection || connection.status !== "active") {
      return failure(NOT_FOUND);
    }

    const client = createBankingClient(getEnableBankingConfig());
    const aspsp = await findAspsp(client, connection);
    if (!aspsp.ok) return failure(aspsp.error.message);

    const state = await setReauthorizationState(session.user.id, connectionId);
    if (!state) return failure(NOT_FOUND);
    const authorization = await requestAuthorization(
      client,
      aspsp.value,
      connection.psuType,
      state
    );
    if (!authorization.ok) return failure(authorization.error.message);
    authorizationUrl = authorization.value.url;
  } catch (error) {
    console.error("Re-authorizing a bank failed:", error);
    return failure(errorMessage(error));
  }

  redirect(authorizationUrl);
}

/** Hides a pending attempt; the row stays in the database. */
export async function discardConnectionAction(
  formData: FormData
): Promise<ActionResult> {
  const connectionId = String(formData.get("connectionId") ?? "");
  try {
    const session = await requireFinances();
    const discarded = await discardConnection(session.user.id, connectionId);
    if (!discarded) return failure(NOT_FOUND);
    revalidatePath(OVERVIEW_PATH, "page");
    return { success: true };
  } catch (error) {
    console.error("Discarding bank connection failed:", error);
    return failure(errorMessage(error));
  }
}

/**
 * Permanently deletes a bank's connection, accounts, balances and movements.
 * Its sessions, replaced ones included, are revoked first; if that fails the
 * data is deleted anyway, since they are never used again and expire.
 */
export async function deleteBankDataAction(
  formData: FormData
): Promise<ActionResult> {
  const connectionId = String(formData.get("connectionId") ?? "");
  try {
    const session = await requireFinances();
    const connection = await findConnectionForUser(
      session.user.id,
      connectionId
    );
    if (!connection) return failure(NOT_FOUND);

    if (connection.status === "active") {
      const client = createBankingClient(getEnableBankingConfig());
      const replaced = await listReplacedSessionIds(
        session.user.id,
        connection.id
      );
      for (const sessionId of [connection.sessionId, ...replaced]) {
        const revoked = await client.deleteSession(sessionId);
        if (!revoked.ok) {
          console.error(
            "Revoking a bank session failed; deleting the data anyway:",
            revoked.error.message
          );
        }
      }
    }

    const deleted = await deleteConnection(session.user.id, connection.id);
    if (!deleted) return failure(NOT_FOUND);
    revalidatePath(OVERVIEW_PATH, "page");
    return { success: true };
  } catch (error) {
    console.error("Deleting bank data failed:", error);
    return failure(errorMessage(error));
  }
}
