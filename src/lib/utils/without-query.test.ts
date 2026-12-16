import { describe, expect, it } from "vitest";

import { withoutQuery } from "./without-query";

describe("withoutQuery", () => {
  it.each([
    ["https://example.com/es/finances/c-1?scope=all&q=clinic&min=20"],
    ["https://example.com/es/finances/c-1#q=clinic"],
    ["https://example.com/es/finances/c-1?q=clinic#top"],
    ["https://example.com/es/finances/c-1"],
  ])("keeps only the page of %s", (url) => {
    expect(withoutQuery(url)).toBe("https://example.com/es/finances/c-1");
  });
});
