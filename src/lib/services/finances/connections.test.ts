import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({
  query: vi.fn(),
}));

import { query } from "@/lib/db";

import {
  activateConnectionByState,
  countMovementsForConnection,
  createPendingConnection,
  deleteConnection,
  discardConnection,
  findConnectionForUser,
  isSyncFailureNoticeDue,
  listConnectionsForUser,
  listConnectionsToSync,
  listConsentRemindersDue,
  listReplacedSessionIds,
  markConsentReminderSent,
  markSyncFailureNotified,
  recordSyncResult,
  setReauthorizationState,
} from "./connections";

const queryMock = vi.mocked(query);
const CONNECTION_ID = "11111111-1111-4111-8111-111111111111";

const PENDING_ROW = {
  id: "c-2",
  aspsp_name: "Triodos Bank",
  aspsp_country: "ES",
  aspsp_logo: null,
  psu_type: "personal",
  status: "pending",
  state: "abc",
  session_id: null,
  valid_until: null,
  last_synced_at: null,
  last_sync_error: null,
  created_at: new Date("2026-11-08T10:00:00Z"),
};

const ACTIVE_ROW = {
  id: "c-1",
  aspsp_name: "Trade Republic",
  aspsp_country: "DE",
  aspsp_logo: "https://enablebanking.com/brands/DE/Trade_Republic/",
  psu_type: "business",
  status: "active",
  state: null,
  session_id: "s-1",
  valid_until: new Date("2027-02-06T00:00:00Z"),
  last_synced_at: new Date("2026-11-08T11:00:00Z"),
  last_sync_error: "rate limited",
  created_at: new Date("2026-11-07T10:00:00Z"),
};

describe("createPendingConnection", () => {
  beforeEach(() => queryMock.mockReset());

  it("inserts a pending row with the logo and returns its id and a random state", async () => {
    queryMock.mockResolvedValue({ rows: [{ id: "c-1" }] } as never);
    const params = {
      userId: "u-1",
      aspspName: "Trade Republic",
      aspspCountry: "DE",
      aspspLogo: "https://logo",
      psuType: "personal" as const,
    };

    const first = await createPendingConnection(params);
    const second = await createPendingConnection(params);

    expect(first.id).toBe("c-1");
    expect(first.state).toMatch(/^[0-9a-f]{48}$/);
    expect(second.state).not.toBe(first.state);

    const [sql, values] = queryMock.mock.calls[0];
    expect(sql).toContain("INSERT INTO bank_connections");
    expect(values).toEqual([
      "u-1",
      "Trade Republic",
      "DE",
      "https://logo",
      "personal",
      first.state,
    ]);
  });
});

describe("activateConnectionByState", () => {
  beforeEach(() => queryMock.mockReset());

  const params = {
    userId: "u-1",
    state: "state-1",
    sessionId: "s-1",
    validUntil: "2027-02-06T00:00:00Z",
  };

  it("returns the id when exactly one row of that user matched", async () => {
    queryMock.mockResolvedValue({
      rowCount: 1,
      rows: [{ id: "c-1" }],
    } as never);

    await expect(activateConnectionByState(params)).resolves.toEqual({
      id: "c-1",
    });

    const [sql, values] = queryMock.mock.calls[0];
    expect(sql).toContain("state = $");
    expect(sql).toContain("user_id = $");
    expect(sql).toContain("discarded_at IS NULL");
    // Active rows match too: that is how a bank is re-authorized.
    expect(sql).not.toContain("status = 'pending'");
    expect(sql).toContain("consent_reminder_sent_at = NULL");
    expect(sql).toContain("array_append(replaced_session_ids, session_id)");
    expect(values).toContain("state-1");
    expect(values).toContain("u-1");
  });

  it("returns null when nothing matched (unknown, reused or foreign state)", async () => {
    queryMock.mockResolvedValue({ rowCount: 0, rows: [] } as never);

    await expect(activateConnectionByState(params)).resolves.toBeNull();
  });
});

describe("setReauthorizationState", () => {
  beforeEach(() => queryMock.mockReset());

  it("stores a new random state on an active row of that user only", async () => {
    queryMock.mockResolvedValue({
      rowCount: 1,
      rows: [{ state: "stored" }],
    } as never);

    await expect(setReauthorizationState("u-1", CONNECTION_ID)).resolves.toBe(
      "stored"
    );

    const [sql, values] = queryMock.mock.calls[0];
    expect(sql).toMatch(/user_id = \$/);
    expect(sql).toContain("status = 'active'");
    expect(sql).not.toContain("session_id");
    expect(values).toEqual([
      "u-1",
      CONNECTION_ID,
      expect.stringMatching(/^[0-9a-f]{48}$/),
    ]);
  });

  it("reuses the state of an unfinished attempt, so both can complete", async () => {
    queryMock.mockResolvedValue({
      rowCount: 1,
      rows: [{ state: "unfinished" }],
    } as never);

    await expect(setReauthorizationState("u-1", CONNECTION_ID)).resolves.toBe(
      "unfinished"
    );
    expect(queryMock.mock.calls[0][0]).toContain("COALESCE(state, $3)");
  });

  it("returns null when nothing matched or the id is not a UUID", async () => {
    queryMock.mockResolvedValue({ rowCount: 0, rows: [] } as never);

    await expect(
      setReauthorizationState("u-1", CONNECTION_ID)
    ).resolves.toBeNull();
    await expect(setReauthorizationState("u-1", "nope")).resolves.toBeNull();
    expect(queryMock).toHaveBeenCalledTimes(1);
  });
});

describe("listReplacedSessionIds", () => {
  beforeEach(() => queryMock.mockReset());

  it("returns the earlier sessions of that user's connection", async () => {
    queryMock.mockResolvedValue({
      rows: [{ replaced_session_ids: ["s-0"] }],
    } as never);

    await expect(listReplacedSessionIds("u-1", CONNECTION_ID)).resolves.toEqual(
      ["s-0"]
    );
    const [sql, values] = queryMock.mock.calls[0];
    expect(sql).toMatch(/user_id = \$/);
    expect(values).toEqual(["u-1", CONNECTION_ID]);
  });

  it("returns nothing for an unknown connection or an invalid id", async () => {
    queryMock.mockResolvedValue({ rows: [] } as never);

    await expect(listReplacedSessionIds("u-1", CONNECTION_ID)).resolves.toEqual(
      []
    );
    await expect(listReplacedSessionIds("u-1", "nope")).resolves.toEqual([]);
    expect(queryMock).toHaveBeenCalledTimes(1);
  });
});

describe("consent reminders", () => {
  beforeEach(() => queryMock.mockReset());

  it("lists active connections within 7 days of expiry and not reminded yet", async () => {
    const validUntil = new Date("2026-12-20T00:00:00Z");
    queryMock.mockResolvedValue({
      rows: [
        {
          id: "c-1",
          aspsp_name: "BBVA",
          user_email: "ana@example.com",
          valid_until: validUntil,
        },
      ],
    } as never);

    const due = await listConsentRemindersDue(new Date("2026-12-15T06:00:00Z"));

    const [sql, values] = queryMock.mock.calls[0];
    expect(sql).toContain("status = 'active'");
    expect(sql).toContain("discarded_at IS NULL");
    expect(sql).toContain("consent_reminder_sent_at IS NULL");
    expect(values).toEqual([new Date("2026-12-22T06:00:00Z")]);
    expect(due).toEqual([
      {
        id: "c-1",
        aspspName: "BBVA",
        userEmail: "ana@example.com",
        validUntil,
      },
    ]);
  });

  it("stores when the reminder was sent", async () => {
    queryMock.mockResolvedValue({ rowCount: 1, rows: [] } as never);
    const at = new Date("2026-12-15T06:00:00Z");

    await markConsentReminderSent("c-1", at);

    expect(queryMock.mock.calls[0][1]).toEqual(["c-1", at]);
  });
});

describe("findConnectionForUser", () => {
  beforeEach(() => queryMock.mockReset());

  it("filters by user and id and maps the row", async () => {
    queryMock.mockResolvedValue({ rows: [ACTIVE_ROW] } as never);

    const connection = await findConnectionForUser("u-1", CONNECTION_ID);

    const [sql, values] = queryMock.mock.calls[0];
    expect(sql).toMatch(/user_id = \$/);
    expect(sql).toContain("discarded_at IS NULL");
    expect(values).toEqual(["u-1", CONNECTION_ID]);
    expect(connection).toMatchObject({ id: "c-1", status: "active" });
  });

  it("returns null when no row matched", async () => {
    queryMock.mockResolvedValue({ rows: [] } as never);

    await expect(
      findConnectionForUser("u-2", CONNECTION_ID)
    ).resolves.toBeNull();
  });

  it("returns null for an id that is not a UUID without querying", async () => {
    await expect(findConnectionForUser("u-1", "abc")).resolves.toBeNull();
    expect(queryMock).not.toHaveBeenCalled();
  });
});

describe("discardConnection", () => {
  beforeEach(() => queryMock.mockReset());

  it("discards only a pending row of that user", async () => {
    queryMock.mockResolvedValue({ rowCount: 1, rows: [] } as never);

    await expect(discardConnection("u-1", CONNECTION_ID)).resolves.toBe(true);

    const [sql, values] = queryMock.mock.calls[0];
    expect(sql).toMatch(/user_id = \$/);
    expect(sql).toContain("status = 'pending'");
    expect(sql).toContain("discarded_at = NOW()");
    expect(values).toEqual(["u-1", CONNECTION_ID]);
  });

  it("returns false when nothing matched", async () => {
    queryMock.mockResolvedValue({ rowCount: 0, rows: [] } as never);

    await expect(discardConnection("u-1", CONNECTION_ID)).resolves.toBe(false);
  });
});

describe("recordSyncResult", () => {
  beforeEach(() => queryMock.mockReset());

  it("stores the sync time and error", async () => {
    queryMock.mockResolvedValue({ rowCount: 1, rows: [] } as never);
    const at = new Date("2026-11-08T12:00:00Z");

    await recordSyncResult("c-1", { at, error: "boom" });

    const [sql, values] = queryMock.mock.calls[0];
    expect(sql).toContain("last_synced_at");
    expect(sql).toContain("last_sync_error");
    expect(values).toEqual(["c-1", at, "boom"]);
  });

  it("extends the failure streak on error and clears it on success", async () => {
    queryMock.mockResolvedValue({ rowCount: 1, rows: [] } as never);

    await recordSyncResult("c-1", { at: new Date(), error: null });

    const sql = String(queryMock.mock.calls[0][0]);
    expect(sql).toContain("consecutive_sync_failures + 1");
    expect(sql).toContain("sync_failure_notified_at");
  });
});

describe("listConnectionsToSync", () => {
  beforeEach(() => queryMock.mockReset());

  it("returns active, unexpired connections not synced in the last hour", async () => {
    queryMock.mockResolvedValue({
      rows: [
        {
          id: "c-1",
          user_id: "u-1",
          aspsp_name: "BBVA",
          user_email: "ana@example.com",
        },
      ],
    } as never);
    const now = new Date("2026-12-15T06:00:00Z");

    const connections = await listConnectionsToSync(now);

    const [sql, values] = queryMock.mock.calls[0];
    expect(sql).toContain("status = 'active'");
    expect(sql).toContain("discarded_at IS NULL");
    expect(sql).toContain("valid_until > $1");
    expect(sql).toContain("last_synced_at < $2");
    expect(values).toEqual([now, new Date("2026-12-15T05:00:00Z")]);
    expect(connections).toEqual([
      {
        id: "c-1",
        userId: "u-1",
        aspspName: "BBVA",
        userEmail: "ana@example.com",
      },
    ]);
  });
});

describe("sync failure notice", () => {
  beforeEach(() => queryMock.mockReset());

  it("is due from the second failure in a row, until it has been sent", async () => {
    queryMock.mockResolvedValueOnce({ rowCount: 1, rows: [{}] } as never);
    queryMock.mockResolvedValueOnce({ rowCount: 0, rows: [] } as never);

    expect(await isSyncFailureNoticeDue("c-1")).toBe(true);
    expect(await isSyncFailureNoticeDue("c-1")).toBe(false);

    const [sql, values] = queryMock.mock.calls[0];
    expect(sql).toContain("consecutive_sync_failures >= $2");
    expect(sql).toContain("sync_failure_notified_at IS NULL");
    expect(values).toEqual(["c-1", 2]);
  });

  it("stores when the notice was sent", async () => {
    queryMock.mockResolvedValue({ rowCount: 1, rows: [] } as never);
    const at = new Date("2026-12-15T06:00:00Z");

    await markSyncFailureNotified("c-1", at);

    expect(queryMock.mock.calls[0][1]).toEqual(["c-1", at]);
  });
});

describe("listConnectionsForUser", () => {
  beforeEach(() => queryMock.mockReset());

  it("maps pending and active rows, newest first, excluding discarded ones", async () => {
    queryMock.mockResolvedValue({ rows: [PENDING_ROW, ACTIVE_ROW] } as never);

    const connections = await listConnectionsForUser("u-1");

    const sql = String(queryMock.mock.calls[0][0]);
    expect(sql).toContain("created_at DESC");
    expect(sql).toContain("discarded_at IS NULL");
    expect(queryMock.mock.calls[0][1]).toEqual(["u-1"]);
    expect(connections).toEqual([
      {
        id: "c-2",
        aspspName: "Triodos Bank",
        aspspCountry: "ES",
        aspspLogo: null,
        psuType: "personal",
        createdAt: "2026-11-08T10:00:00.000Z",
        lastSyncedAt: null,
        lastSyncError: null,
        status: "pending",
        state: "abc",
      },
      {
        id: "c-1",
        aspspName: "Trade Republic",
        aspspCountry: "DE",
        aspspLogo: "https://enablebanking.com/brands/DE/Trade_Republic/",
        psuType: "business",
        createdAt: "2026-11-07T10:00:00.000Z",
        lastSyncedAt: "2026-11-08T11:00:00.000Z",
        lastSyncError: "rate limited",
        status: "active",
        sessionId: "s-1",
        validUntil: "2027-02-06T00:00:00.000Z",
      },
    ]);
  });
});

describe("deleteConnection", () => {
  beforeEach(() => queryMock.mockReset());

  it("deletes only that user's row, whatever its status", async () => {
    queryMock.mockResolvedValue({ rowCount: 1, rows: [] } as never);

    await expect(deleteConnection("u-1", CONNECTION_ID)).resolves.toBe(true);

    const [sql, values] = queryMock.mock.calls[0];
    expect(sql).toMatch(/^DELETE FROM bank_connections/);
    expect(sql).toMatch(/user_id = \$/);
    expect(sql).not.toContain("status");
    expect(values).toEqual(["u-1", CONNECTION_ID]);
  });

  it("returns false when nothing matched", async () => {
    queryMock.mockResolvedValue({ rowCount: 0, rows: [] } as never);

    await expect(deleteConnection("u-2", CONNECTION_ID)).resolves.toBe(false);
  });

  it("ignores an id that is not a UUID without querying", async () => {
    await expect(deleteConnection("u-1", "nope")).resolves.toBe(false);
    expect(queryMock).not.toHaveBeenCalled();
  });
});

describe("countMovementsForConnection", () => {
  beforeEach(() => queryMock.mockReset());

  it("counts the stored movements of that user's connection", async () => {
    queryMock.mockResolvedValue({ rows: [{ count: "312" }] } as never);

    await expect(
      countMovementsForConnection("u-1", CONNECTION_ID)
    ).resolves.toBe(312);

    const [sql, values] = queryMock.mock.calls[0];
    expect(sql).toContain("bank_transactions");
    expect(sql).toMatch(/user_id = \$/);
    expect(values).toEqual(["u-1", CONNECTION_ID]);
  });

  it("returns 0 for an id that is not a UUID without querying", async () => {
    await expect(countMovementsForConnection("u-1", "nope")).resolves.toBe(0);
    expect(queryMock).not.toHaveBeenCalled();
  });
});
