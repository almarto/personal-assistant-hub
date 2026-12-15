import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./connections", () => ({
  isSyncFailureNoticeDue: vi.fn(),
  listConnectionsToSync: vi.fn(),
  markSyncFailureNotified: vi.fn(),
  recordSyncResult: vi.fn(),
}));
vi.mock("./accounts", () => ({ listAccountsForConnection: vi.fn() }));
vi.mock("./sync", () => ({ syncConnection: vi.fn() }));

import type { IEmailService } from "@/lib/services/email/types";

import { listAccountsForConnection } from "./accounts";
import type { BankingClient } from "./client";
import {
  isSyncFailureNoticeDue,
  listConnectionsToSync,
  markSyncFailureNotified,
  recordSyncResult,
} from "./connections";
import { syncConnection } from "./sync";
import { syncAllConnections } from "./sync-all";

const listMock = vi.mocked(listConnectionsToSync);
const accountsMock = vi.mocked(listAccountsForConnection);
const syncMock = vi.mocked(syncConnection);
const dueMock = vi.mocked(isSyncFailureNoticeDue);
const markMock = vi.mocked(markSyncFailureNotified);
const recordMock = vi.mocked(recordSyncResult);
const sendEmailMock = vi.fn<IEmailService["sendEmail"]>();

const NOW = new Date("2026-12-15T06:00:00Z");
const BBVA = {
  id: "c-1",
  userId: "u-1",
  aspspName: "BBVA",
  userEmail: "ana@example.com",
};
const TRIODOS = {
  id: "c-2",
  userId: "u-2",
  aspspName: "Triodos Bank",
  userEmail: "luis@example.com",
};
const FAILED = {
  ok: false,
  insertedBooked: 0,
  error: "Cuenta Ana: HTTP 500",
} as const;

function run() {
  return syncAllConnections({
    client: {} as BankingClient,
    emailService: { sendEmail: sendEmailMock },
    financesUrl: "https://app.example.com/es/finances",
    now: NOW,
  });
}

describe("syncAllConnections", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    listMock.mockResolvedValue([BBVA, TRIODOS]);
    accountsMock.mockResolvedValue([]);
    syncMock.mockResolvedValue({ ok: true, insertedBooked: 1 });
    dueMock.mockResolvedValue(false);
    sendEmailMock.mockResolvedValue({ success: true });
  });

  it("syncs every listed connection with its owner's accounts", async () => {
    expect(await run()).toEqual({ synced: 2, failed: 0 });

    expect(listMock).toHaveBeenCalledWith(NOW);
    expect(accountsMock).toHaveBeenCalledWith("u-1", "c-1");
    expect(accountsMock).toHaveBeenCalledWith("u-2", "c-2");
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it("carries on after a bank fails, without an email on the first failure", async () => {
    syncMock.mockResolvedValueOnce(FAILED);

    expect(await run()).toEqual({ synced: 1, failed: 1 });

    expect(syncMock).toHaveBeenCalledTimes(2);
    expect(dueMock).toHaveBeenCalledExactlyOnceWith("c-1");
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it("emails only the owner when the notice is due, without the bank's error", async () => {
    syncMock.mockResolvedValueOnce(FAILED);
    dueMock.mockResolvedValue(true);

    await run();

    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    const email = sendEmailMock.mock.calls[0][0];
    expect(email.to).toBe("ana@example.com");
    expect(email.subject).toContain("BBVA");
    expect(email.text).toContain("https://app.example.com/es/finances/c-1");
    expect(email.text).not.toContain("Cuenta Ana");
    expect(markMock).toHaveBeenCalledExactlyOnceWith("c-1", NOW);
  });

  it("leaves the notice due when the email cannot be sent", async () => {
    syncMock.mockResolvedValueOnce(FAILED);
    dueMock.mockResolvedValue(true);
    sendEmailMock.mockResolvedValue({ success: false, error: "down" });

    expect(await run()).toEqual({ synced: 1, failed: 1 });

    expect(markMock).not.toHaveBeenCalled();
  });

  it("records an unexpected error as a failed sync and carries on", async () => {
    accountsMock.mockRejectedValueOnce(new Error("db down"));

    expect(await run()).toEqual({ synced: 1, failed: 1 });

    expect(recordMock).toHaveBeenCalledWith("c-1", {
      at: NOW,
      error: "db down",
    });
    expect(dueMock).toHaveBeenCalledWith("c-1");
  });

  it("carries on when recording or notifying fails too", async () => {
    accountsMock.mockRejectedValueOnce(new Error("db down"));
    recordMock.mockRejectedValueOnce(new Error("db down"));

    expect(await run()).toEqual({ synced: 1, failed: 1 });
  });
});
