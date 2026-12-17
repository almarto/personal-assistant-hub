import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ query: vi.fn() }));

import { query } from "@/lib/db";

import { getHubLayout, saveHubLayout } from "./hub-layouts";

describe("getHubLayout", () => {
  beforeEach(() => {
    vi.mocked(query).mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows every available card to a user who never changed them", async () => {
    vi.mocked(query).mockResolvedValue({ rows: [] } as never);

    expect(await getHubLayout("user-1", ["babyTracker", "schedule"])).toEqual({
      visible: ["babyTracker", "schedule"],
      hidden: [],
    });
  });

  it("completes the saved layout with new cards", async () => {
    vi.mocked(query).mockResolvedValue({
      rows: [{ visible: ["schedule"], hidden: ["babyTracker"] }],
    } as never);

    expect(
      await getHubLayout("user-1", ["babyTracker", "schedule", "commute"])
    ).toEqual({ visible: ["schedule", "commute"], hidden: ["babyTracker"] });
    expect(vi.mocked(query).mock.calls[0][1]).toEqual(["user-1"]);
  });

  it("falls back to the default order when the layout cannot be read", async () => {
    const error = new Error('relation "hub_layouts" does not exist');
    vi.mocked(query).mockRejectedValue(error);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await getHubLayout("user-1", ["schedule"])).toEqual({
      visible: ["schedule"],
      hidden: [],
    });
    expect(log).toHaveBeenCalledWith(expect.any(String), error);
  });
});

describe("saveHubLayout", () => {
  it("replaces the user's layout in one query", async () => {
    vi.mocked(query).mockReset();
    vi.mocked(query).mockResolvedValue({ rows: [] } as never);

    await saveHubLayout("user-1", { visible: ["schedule"], hidden: ["commute"] });

    expect(query).toHaveBeenCalledTimes(1);
    const [sql, params] = vi.mocked(query).mock.calls[0];
    expect(sql).toContain("ON CONFLICT (user_id) DO UPDATE");
    expect(params).toEqual(["user-1", ["schedule"], ["commute"]]);
  });
});
