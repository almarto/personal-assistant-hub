import { describe, expect, it } from "vitest";

import { parseTab } from "./tabs";

describe("parseTab", () => {
  it("reads a known section", () => {
    expect(parseTab("payments")).toBe("payments");
  });

  it.each(["unknown", "", null])("opens the summary for %j", (value) => {
    expect(parseTab(value)).toBe("summary");
  });
});
