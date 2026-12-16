import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ query: vi.fn() }));

import { query } from "@/lib/db";

import { getItem, getLocationPath } from "./inventory";

const queryMock = vi.mocked(query);

describe("getLocationPath", () => {
  beforeEach(() => {
    queryMock.mockReset();
    queryMock.mockResolvedValue({ rows: [] } as never);
  });

  it("only reads the user's own locations, parents included", async () => {
    await getLocationPath("location-1", "user-1");

    const [text, params] = queryMock.mock.calls[0];
    expect(params).toEqual(["location-1", "user-1"]);
    expect(text.match(/user_id = \$2/g)).toHaveLength(2);
  });

  it("is limited to the item's owner when reading an item", async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{ id: "item-1", location_id: "location-1" }],
    } as never);

    await getItem("item-1", "user-1");

    expect(queryMock).toHaveBeenLastCalledWith(expect.any(String), [
      "location-1",
      "user-1",
    ]);
  });
});
