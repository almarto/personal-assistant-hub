import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => ({ getSession: vi.fn() }));
vi.mock("@/lib/db", () => ({ pool: { query: vi.fn() } }));

import { pool } from "@/lib/db";
import { getSession } from "@/lib/session";

import {
  getPotentialShareUsersAction,
  getSharesAction,
  shareBabyAction,
  unshareBabyAction,
} from "./baby";

const BABY_ID = "11111111-1111-4111-8111-111111111111";
const MANAGER_ID = "manager";
const CAREGIVER_ID = "caregiver";
const ROWS = [{ id: "someone", name: "Someone", email: "someone@example.com" }];

const queryMock = vi.fn();

function signInAs(userId: string | null) {
  vi.mocked(getSession).mockResolvedValue(
    (userId ? { user: { id: userId } } : null) as never
  );
}

/** Every statement except the permission check. */
function statementsRun(): string[] {
  return queryMock.mock.calls
    .map(([sql]) => String(sql))
    .filter((sql) => !sql.includes("SELECT 1"));
}

beforeEach(() => {
  queryMock.mockReset();
  queryMock.mockImplementation(async (sql: string, values: string[]) => {
    if (!sql.includes("SELECT 1")) return { rows: ROWS, rowCount: 1 };
    const allowed = values[0] === BABY_ID && values[1] === MANAGER_ID;
    return { rows: [], rowCount: allowed ? 1 : 0 };
  });
  vi.mocked(pool.query).mockImplementation(queryMock as never);
});

describe.each([
  ["signed out", null, "Unauthorized"],
  ["signed in as a caregiver", CAREGIVER_ID, "Forbidden"],
])("baby sharing when %s", (_case, userId, error) => {
  beforeEach(() => signInAs(userId));

  it("does not list the users", async () => {
    await expect(getPotentialShareUsersAction(BABY_ID)).rejects.toThrow(error);
    expect(statementsRun()).toEqual([]);
  });

  it("does not list who has access", async () => {
    await expect(getSharesAction(BABY_ID)).rejects.toThrow(error);
    expect(statementsRun()).toEqual([]);
  });

  it("does not give access", async () => {
    const result = await shareBabyAction(BABY_ID, CAREGIVER_ID, "parent");

    expect(result).toMatchObject({
      success: false,
      error: expect.stringContaining(error),
    });
    expect(statementsRun()).toEqual([]);
  });

  it("does not remove access", async () => {
    const result = await unshareBabyAction(BABY_ID, "someone");

    expect(result).toMatchObject({
      success: false,
      error: expect.stringContaining(error),
    });
    expect(statementsRun()).toEqual([]);
  });
});

describe("baby sharing when signed in as the owner or a parent", () => {
  beforeEach(() => signInAs(MANAGER_ID));

  it("lists the users and who has access", async () => {
    await expect(getPotentialShareUsersAction(BABY_ID)).resolves.toEqual(ROWS);
    await expect(getSharesAction(BABY_ID)).resolves.toEqual(ROWS);
  });

  it("does not list the users for a baby that does not exist", async () => {
    await expect(
      getPotentialShareUsersAction("22222222-2222-4222-8222-222222222222")
    ).rejects.toThrow("Forbidden");
    expect(statementsRun()).toEqual([]);
  });

  it("gives and removes access", async () => {
    await expect(
      shareBabyAction(BABY_ID, "someone", "caregiver")
    ).resolves.toEqual({ success: true });
    await expect(unshareBabyAction(BABY_ID, "someone")).resolves.toEqual({
      success: true,
    });
    expect(statementsRun()).toHaveLength(2);
  });
});
