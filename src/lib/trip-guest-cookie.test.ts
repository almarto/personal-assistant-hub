import { describe, expect, it } from "vitest";

import { guestCookieName, guestTripIds } from "./trip-guest-cookie";

describe("guestTripIds", () => {
  it("finds the trips among the other cookies", () => {
    const names = [guestCookieName("1"), "NEXT_LOCALE", guestCookieName("2")];
    expect(guestTripIds(names)).toEqual(["1", "2"]);
  });
});
