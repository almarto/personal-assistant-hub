import { beforeEach, describe, expect, it, vi } from "vitest";

const transactionQuery = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({
  withTransaction: vi.fn((run) => run(transactionQuery)),
}));
vi.mock("./connections", () => ({ activateConnectionByState: vi.fn() }));
vi.mock("./accounts", () => ({
  assignAccountUids: vi.fn(),
  listStoredAccounts: vi.fn(),
  upsertAccounts: vi.fn(),
}));
vi.mock("./transactions", () => ({ replacePendingTransactions: vi.fn() }));

import type { StoredAccount } from "./accounts";
import {
  assignAccountUids,
  listStoredAccounts,
  upsertAccounts,
} from "./accounts";
import { activateConnectionByState } from "./connections";
import { matchSessionUids, saveBankSession } from "./session-accounts";
import { replacePendingTransactions } from "./transactions";
import type { BankAccountInfo } from "./types";

const activateMock = vi.mocked(activateConnectionByState);
const assignMock = vi.mocked(assignAccountUids);
const listMock = vi.mocked(listStoredAccounts);
const upsertMock = vi.mocked(upsertAccounts);
const replacePendingMock = vi.mocked(replacePendingTransactions);

function stored(
  id: string,
  uid: string | null,
  identificationHash: string | null,
  currency: string | null = "EUR"
): StoredAccount {
  return {
    id,
    connectionId: "c-1",
    uid,
    identificationHash,
    name: null,
    product: null,
    ibanLast4: null,
    currency,
  };
}

function fromBank(
  uid: string,
  identificationHash: string | null,
  currency: string | null = "EUR"
): BankAccountInfo {
  return {
    uid,
    identificationHash,
    name: null,
    product: null,
    iban: null,
    currency,
    raw: {},
  };
}

describe("matchSessionUids", () => {
  it("gives a stored account the new uid of the account with its hash", () => {
    const uids = matchSessionUids(
      [stored("a-1", "old-1", "h1"), stored("a-2", "old-2", "h2")],
      [fromBank("new-2", "h2"), fromBank("new-1", "h1")]
    );

    expect([...uids]).toEqual([
      ["a-1", "new-1"],
      ["a-2", "new-2"],
    ]);
  });

  it("removes access from accounts missing in the session", () => {
    const uids = matchSessionUids(
      [stored("a-1", "old-1", "h1"), stored("a-2", "old-2", "h2")],
      [fromBank("new-1", "h1"), fromBank("new-3", "h3")]
    );

    expect(uids.get("a-2")).toBeNull();
    expect([...uids.values()]).not.toContain("new-3");
  });

  it("restores an account that had lost access", () => {
    const uids = matchSessionUids(
      [stored("a-1", null, "h1")],
      [fromBank("new-1", "h1")]
    );

    expect(uids.get("a-1")).toBe("new-1");
  });

  it("tells accounts with the same hash apart by currency", () => {
    const uids = matchSessionUids(
      [stored("eur", "o-1", "h1", "EUR"), stored("usd", "o-2", "h1", "USD")],
      [fromBank("n-usd", "h1", "USD"), fromBank("n-eur", "h1", "EUR")]
    );

    expect(uids.get("eur")).toBe("n-eur");
    expect(uids.get("usd")).toBe("n-usd");
  });

  it("never gives an account the uid of another currency", () => {
    const uids = matchSessionUids(
      [stored("eur", "o-1", "h1", "EUR"), stored("usd", "o-2", "h1", "USD")],
      [fromBank("n-usd", "h1", "USD")]
    );

    expect(uids.get("eur")).toBeNull();
    expect(uids.get("usd")).toBe("n-usd");
  });

  it("matches by hash alone when a currency is missing, after exact matches", () => {
    const uids = matchSessionUids(
      [stored("none", "o-1", "h1", null), stored("usd", "o-2", "h1", "USD")],
      [fromBank("n-usd", "h1", "USD"), fromBank("n-eur", "h1", "EUR")]
    );

    expect(uids.get("none")).toBe("n-eur");
    expect(uids.get("usd")).toBe("n-usd");
  });

  it("falls back to the uid, and never matches two missing hashes", () => {
    const uids = matchSessionUids(
      [stored("a-1", "same", null), stored("a-2", "old-2", null)],
      [fromBank("new-2", null), fromBank("same", null)]
    );

    expect(uids.get("a-1")).toBe("same");
    expect(uids.get("a-2")).toBeNull();
  });
});

describe("saveBankSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    activateMock.mockResolvedValue({ id: "c-1" });
  });

  const session = {
    userId: "u-1",
    state: "state-1",
    sessionId: "s-1",
    validUntil: "2027-02-06T00:00:00Z",
  };

  it("only inserts the accounts of a new connection", async () => {
    const accounts = [fromBank("u-1", "h1")];
    const saved = [stored("a-1", "u-1", "h1")];
    listMock.mockResolvedValue([]);
    upsertMock.mockResolvedValue(saved);

    await expect(saveBankSession({ ...session, accounts })).resolves.toEqual({
      connectionId: "c-1",
      accounts: saved,
    });

    expect(assignMock).not.toHaveBeenCalled();
    expect(upsertMock).toHaveBeenCalledWith("c-1", accounts, transactionQuery);
  });

  it("moves stored accounts to the new session before saving them", async () => {
    listMock.mockResolvedValue([
      stored("a-1", "old-1", "h1"),
      stored("a-2", "old-2", "h2"),
    ]);
    upsertMock.mockResolvedValue([stored("a-1", "new-1", "h1")]);

    await saveBankSession({ ...session, accounts: [fromBank("new-1", "h1")] });

    expect(assignMock).toHaveBeenCalledWith(
      "c-1",
      new Map([
        ["a-1", "new-1"],
        ["a-2", null],
      ]),
      transactionQuery
    );
    expect(assignMock.mock.invocationCallOrder[0]).toBeLessThan(
      upsertMock.mock.invocationCallOrder[0]
    );
    expect(replacePendingMock).toHaveBeenCalledExactlyOnceWith(
      "a-2",
      [],
      transactionQuery
    );
  });

  it("replaces the session in the same transaction as the accounts", async () => {
    listMock.mockResolvedValue([]);
    upsertMock.mockRejectedValue(new Error("db down"));

    await expect(
      saveBankSession({ ...session, accounts: [fromBank("u-1", "h1")] })
    ).rejects.toThrow("db down");

    expect(activateMock).toHaveBeenCalledWith(session, transactionQuery);
    expect(listMock).toHaveBeenCalledWith("c-1", transactionQuery);
  });

  it("saves nothing when no connection has that state", async () => {
    activateMock.mockResolvedValue(null);

    await expect(
      saveBankSession({ ...session, accounts: [fromBank("u-1", "h1")] })
    ).resolves.toBeNull();

    expect(upsertMock).not.toHaveBeenCalled();
  });
});
