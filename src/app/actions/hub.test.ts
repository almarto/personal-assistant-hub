import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ query: vi.fn() }));
vi.mock("@/lib/session", () => ({ getSession: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { revalidatePath } from "next/cache";

import { query } from "@/lib/db";
import { getSession } from "@/lib/session";

import { saveHubLayoutAction } from "./hub";

const LAYOUT = { visible: ["schedule"], hidden: ["commute"] };

describe("saveHubLayoutAction", () => {
  beforeEach(() => {
    vi.mocked(query).mockReset();
    vi.mocked(query).mockResolvedValue({ rows: [] } as never);
    vi.mocked(revalidatePath).mockReset();
    vi.mocked(getSession).mockResolvedValue({ user: { id: "user-1" } } as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("saves the layout of the signed-in user and refreshes the home page", async () => {
    expect(await saveHubLayoutAction(LAYOUT)).toEqual({ success: true });
    expect(vi.mocked(query).mock.calls[0][1]).toEqual([
      "user-1",
      ["schedule"],
      ["commute"],
    ]);
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]", "page");
  });

  it("saves nothing without a session", async () => {
    vi.mocked(getSession).mockResolvedValue(null);
    expect(await saveHubLayoutAction(LAYOUT)).toEqual({ success: false });
    expect(query).not.toHaveBeenCalled();
  });

  it("saves nothing when the layout is not valid", async () => {
    expect(
      await saveHubLayoutAction({ visible: ["retired"], hidden: [] })
    ).toEqual({ success: false });
    expect(query).not.toHaveBeenCalled();
  });

  it("reports and logs a database failure", async () => {
    const error = new Error("connection lost");
    vi.mocked(query).mockRejectedValue(error);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await saveHubLayoutAction(LAYOUT)).toEqual({ success: false });
    expect(log).toHaveBeenCalledWith(expect.any(String), error);
  });
});
