import { describe, expect, it } from "vitest";

import { passkeySite } from "./passkey-site";

describe("passkeySite", () => {
  it.each([
    ["https://almarto.es", "almarto.es"],
    ["https://www.almarto.es", "almarto.es"],
    ["https://app.almarto.es/", "almarto.es"],
    ["https://localhost:3000", "localhost"],
    ["https://notalmarto.es", "notalmarto.es"],
    [undefined, "localhost"],
  ])("ties passkeys on %s to %s", (url, rpID) => {
    expect(passkeySite(url).rpID).toBe(rpID);
  });

  it("accepts the configured address and both main ones", () => {
    expect(passkeySite("https://app.almarto.es/").origin).toEqual([
      "https://app.almarto.es",
      "https://almarto.es",
      "https://www.almarto.es",
    ]);
  });

  it("accepts only the configured address on other domains", () => {
    expect(passkeySite("https://localhost:3000").origin).toEqual([
      "https://localhost:3000",
    ]);
  });
});
