import type { IEmailService } from "@/lib/services/email/types";

import { listAccountsForConnection } from "./accounts";
import type { BankingClient } from "./client";
import type { ConnectionToSync } from "./connections";
import {
  isSyncFailureNoticeDue,
  listConnectionsToSync,
  markSyncFailureNotified,
  recordSyncResult,
} from "./connections";
import { syncConnection } from "./sync";

interface SyncAllParams {
  client: BankingClient;
  emailService: IEmailService;
  /** Absolute URL of the finances page, for links in emails. */
  financesUrl: string;
  now: Date;
}

export interface SyncAllResult {
  synced: number;
  failed: number;
}

/** Syncs one connection; any failure ends up recorded on the connection. */
async function syncOne(
  client: BankingClient,
  connection: ConnectionToSync,
  now: Date
): Promise<boolean> {
  try {
    const accounts = await listAccountsForConnection(
      connection.userId,
      connection.id
    );
    const result = await syncConnection({
      client,
      connectionId: connection.id,
      accounts,
      now,
    });
    if (!result.ok) {
      console.error(`Syncing connection ${connection.id} had errors`);
    }
    return result.ok;
  } catch (error) {
    console.error(`Syncing connection ${connection.id} failed:`, error);
    const message = error instanceof Error ? error.message : String(error);
    await recordSyncResult(connection.id, { at: now, error: message });
    return false;
  }
}

/**
 * Emails the owner once per streak of failures. The bank's error text is left
 * out because it can contain account names.
 */
async function notifyFailureIfDue(
  { emailService, financesUrl, now }: SyncAllParams,
  connection: ConnectionToSync
): Promise<void> {
  if (!(await isSyncFailureNoticeDue(connection.id))) return;

  const email = await emailService.sendEmail({
    to: connection.userEmail,
    subject: `Finanzas: no se puede sincronizar ${connection.aspspName}`,
    text: `Las últimas sincronizaciones de ${connection.aspspName} han fallado, así que sus saldos y movimientos pueden estar desactualizados.\n\nSe volverá a intentar automáticamente. Puedes ver el error aquí:\n${financesUrl}/${connection.id}`,
  });
  if (!email.success) {
    console.error("Sending the sync failure email failed:", email.error);
    return;
  }
  await markSyncFailureNotified(connection.id, now);
}

/** Syncs every due connection, one at a time to be gentle with rate limits. */
export async function syncAllConnections(
  params: SyncAllParams
): Promise<SyncAllResult> {
  const connections = await listConnectionsToSync(params.now);
  let synced = 0;

  for (const connection of connections) {
    try {
      if (await syncOne(params.client, connection, params.now)) {
        synced += 1;
      } else {
        await notifyFailureIfDue(params, connection);
      }
    } catch (error) {
      console.error(
        `Handling the failed sync of ${connection.id} failed:`,
        error
      );
    }
  }

  return { synced, failed: connections.length - synced };
}
