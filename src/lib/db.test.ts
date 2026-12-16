import { beforeEach, describe, expect, it, vi } from "vitest";

const { client, connect } = vi.hoisted(() => {
  const client = { query: vi.fn(), release: vi.fn() };
  return { client, connect: vi.fn() };
});
vi.mock("pg", () => ({
  Pool: class {
    connect = connect;
  },
}));

import { withTransaction } from "./db";

function statements(): unknown[] {
  return client.query.mock.calls.map(([sql]) => sql);
}

describe("withTransaction", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    connect.mockResolvedValue(client);
    client.query.mockResolvedValue({ rows: [] });
  });

  it("commits the work and returns its result", async () => {
    const result = await withTransaction(async (query) => {
      await query("UPDATE a SET b = $1", [1]);
      return "done";
    });

    expect(result).toBe("done");
    expect(statements()).toEqual(["BEGIN", "UPDATE a SET b = $1", "COMMIT"]);
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it("rolls back and rethrows when the work fails", async () => {
    await expect(
      withTransaction(async () => {
        throw new Error("boom");
      })
    ).rejects.toThrow("boom");

    expect(statements()).toEqual(["BEGIN", "ROLLBACK"]);
    expect(client.release).toHaveBeenCalledTimes(1);
  });
});
