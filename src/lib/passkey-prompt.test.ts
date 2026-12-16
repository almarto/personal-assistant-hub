import { describe, expect, it } from "vitest";

import { shouldOfferPasskeys } from "./passkey-prompt";

const BROWSER = {
  path: "/",
  isSupported: true,
  isAnswered: false,
  isPhoneApp: false,
  isLockEnabled: false,
  passkeyCount: 0,
  isImpersonating: false,
};

describe("shouldOfferPasskeys", () => {
  it.each([
    ["a browser without passkeys", {}, true],
    ["a browser when a passkey exists", { passkeyCount: 1 }, false],
    ["the phone app with the lock off", { isPhoneApp: true, passkeyCount: 1 }, true],
    ["the phone app with the lock on", { isPhoneApp: true, isLockEnabled: true }, false],
    ["the trip planner, where some users start", { path: "/trip-planner" }, true],
    ["any other page", { path: "/finances" }, false],
    ["after answering", { isAnswered: true }, false],
    ["without passkey support", { isSupported: false }, false],
    ["an admin acting as another user", { isImpersonating: true }, false],
    ["before the list loads", { passkeyCount: null }, false],
  ])("%s", (_, change, isOffered) => {
    expect(shouldOfferPasskeys({ ...BROWSER, ...change })).toBe(isOffered);
  });
});
