import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SignInResult } from "./passkeys";

const NOW = 1_800_000_000_000;

function fakeStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
}

let matchingQueries: string[];
let attributes: Set<string>;
const reload = vi.fn();

/** The module as a newly loaded page sees it; storage survives. */
async function loadPage() {
  vi.resetModules();
  return import("./app-lock");
}

beforeEach(() => {
  matchingQueries = ["(display-mode: standalone)", "(pointer: coarse)"];
  attributes = new Set();
  reload.mockReset();
  const matchMedia = (query: string) => ({
    matches: matchingQueries.includes(query),
  });
  vi.stubGlobal("localStorage", fakeStorage());
  vi.stubGlobal("sessionStorage", fakeStorage());
  vi.stubGlobal("window", { matchMedia, location: { reload } });
  vi.stubGlobal("matchMedia", matchMedia);
  vi.stubGlobal("document", {
    documentElement: {
      setAttribute: (name: string) => attributes.add(name),
      removeAttribute: (name: string) => attributes.delete(name),
    },
  });
});

function isPageHidden(): boolean {
  return attributes.has("data-app-locked");
}

describe("shouldLock", async () => {
  const { APP_LOCK_AFTER_MS, shouldLock } = await import("./app-lock");
  const inUse = {
    isEnabled: true,
    isPhoneApp: true,
    isUnlocked: true,
    hiddenAt: null,
    now: NOW,
  };
  const underLimit = String(NOW - APP_LOCK_AFTER_MS + 1);
  const atLimit = String(NOW - APP_LOCK_AFTER_MS);

  it("waits 5 minutes", () => {
    expect(APP_LOCK_AFTER_MS).toBe(300_000);
  });

  it.each([
    ["in use", {}, false],
    ["on a fresh start", { isUnlocked: false }, true],
    ["just under 5 minutes away", { hiddenAt: underLimit }, false],
    ["5 minutes away", { hiddenAt: atLimit }, true],
    ["with a corrupt time", { hiddenAt: "abc" }, true],
    ["with a time in the future", { hiddenAt: String(NOW + 1) }, true],
    ["when turned off", { isEnabled: false, isUnlocked: false }, false],
    ["in a browser", { isPhoneApp: false, isUnlocked: false }, false],
  ])("%s", (_, change, locked) => {
    expect(shouldLock({ ...inUse, ...change })).toBe(locked);
  });
});

describe("the lock", () => {
  it("hides the page when the app is hidden and shows it after a quick switch", async () => {
    const lock = await loadPage();
    lock.enableAppLock();
    lock.onAppHidden(NOW);
    expect(isPageHidden()).toBe(true);
    expect(lock.isAppLocked()).toBe(false);

    lock.onAppShown(NOW + 2000);
    expect(isPageHidden()).toBe(false);
    expect(lock.isAppLocked()).toBe(false);
  });

  it("does not hide the page when the lock is off", async () => {
    const lock = await loadPage();
    lock.onAppHidden(NOW);
    expect(isPageHidden()).toBe(false);
  });

  it("does not hide the page in a browser", async () => {
    matchingQueries = [];
    const lock = await loadPage();
    lock.enableAppLock();
    lock.onAppHidden(NOW);
    expect(isPageHidden()).toBe(false);
  });

  it("stays locked after a reload until it is unlocked", async () => {
    const before = await loadPage();
    before.enableAppLock();
    before.onAppHidden(NOW);
    before.onAppShown(NOW + before.APP_LOCK_AFTER_MS);
    expect(before.isAppLocked()).toBe(true);

    const after = await loadPage();
    after.onAppShown(NOW + after.APP_LOCK_AFTER_MS + 1000);
    expect(after.isAppLocked()).toBe(true);
    expect(isPageHidden()).toBe(true);

    after.unlockApp();
    expect(after.isAppLocked()).toBe(false);
    expect(isPageHidden()).toBe(false);
  });

  it("tells its listeners", async () => {
    const lock = await loadPage();
    const listener = vi.fn();
    lock.enableAppLock();
    sessionStorage.removeItem("app-unlocked");
    const unsubscribe = lock.subscribeToAppLock(listener);
    lock.onAppShown(NOW);
    lock.unlockApp();
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    lock.onAppShown(NOW);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("answers the prompt when turned on or off", async () => {
    const lock = await loadPage();
    expect(lock.isPromptAnswered()).toBe(false);
    lock.disableAppLock();
    expect(lock.isPromptAnswered()).toBe(true);
    expect(lock.isAppLockEnabled()).toBe(false);
  });
});

/** Locked on a page that shows the owner's data. */
async function lockedApp() {
  const lock = await loadPage();
  lock.enableAppLock();
  lock.rememberPageUser("owner");
  sessionStorage.removeItem("app-unlocked");
  lock.onAppShown(NOW);
  return lock;
}

describe("unlockFor", () => {
  it("shows the page to its user", async () => {
    const lock = await lockedApp();
    lock.unlockFor("owner");
    expect(isPageHidden()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it("loads the page again, still hidden, for another user", async () => {
    const lock = await lockedApp();
    lock.rememberPageUser("other");
    lock.unlockFor("other");
    expect(isPageHidden()).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);

    attributes.clear();
    const after = await loadPage();
    after.onAppShown(NOW);
    expect(after.isAppLocked()).toBe(false);
  });

  it("loads the page again when its user is unknown", async () => {
    localStorage.setItem("app-lock", "1");
    const lock = await loadPage();
    lock.onAppShown(NOW);
    lock.unlockFor("owner");
    expect(isPageHidden()).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("follows a change of user while unlocked", async () => {
    const lock = await loadPage();
    lock.enableAppLock();
    lock.rememberPageUser("owner");
    lock.rememberPageUser("other");
    lock.onAppHidden(NOW);
    lock.onAppShown(NOW + lock.APP_LOCK_AFTER_MS);
    lock.unlockFor("other");
    expect(lock.isAppLocked()).toBe(false);
  });
});

describe("attachLockScreen", () => {
  it("shows a page without a lock screen, and hides the next one", async () => {
    const lock = await lockedApp();
    const detach = lock.attachLockScreen();
    expect(isPageHidden()).toBe(true);

    detach();
    expect(isPageHidden()).toBe(false);
    expect(lock.isAppLocked()).toBe(true);

    lock.attachLockScreen();
    expect(isPageHidden()).toBe(true);
  });
});

async function passOwnerCheck(): Promise<SignInResult> {
  return { status: "ok", userId: "owner" };
}

describe("unlockAutomatically", () => {

  it("asks once when the layout changes during Face ID", async () => {
    const lock = await lockedApp();
    const check = vi.fn(passOwnerCheck);
    await Promise.all([
      lock.unlockAutomatically(check),
      lock.unlockAutomatically(check),
    ]);
    expect(check).toHaveBeenCalledTimes(1);
    expect(lock.isAppLocked()).toBe(false);
  });

  it("asks again the next time it locks", async () => {
    const lock = await lockedApp();
    const check = vi.fn(passOwnerCheck);
    await lock.unlockAutomatically(check);
    lock.onAppHidden(NOW);
    lock.onAppShown(NOW + lock.APP_LOCK_AFTER_MS);
    await lock.unlockAutomatically(check);
    expect(check).toHaveBeenCalledTimes(2);
  });

  it.each(["failed", "cancelled"] as const)(
    "stays locked when the check is %s",
    async (status) => {
      const lock = await lockedApp();
      expect(await lock.unlockAutomatically(async () => ({ status }))).toBe(
        status
      );
      expect(lock.isAppLocked()).toBe(true);
    }
  );
});

describe("HIDE_BEFORE_PAINT_SCRIPT", () => {
  async function runScript() {
    const { HIDE_BEFORE_PAINT_SCRIPT } = await loadPage();
    new Function(HIDE_BEFORE_PAINT_SCRIPT)();
  }

  it("hides the page on a fresh start", async () => {
    localStorage.setItem("app-lock", "1");
    await runScript();
    expect(isPageHidden()).toBe(true);
  });

  it("hides the page until React checks how long the app was away", async () => {
    localStorage.setItem("app-lock", "1");
    sessionStorage.setItem("app-unlocked", "1");
    sessionStorage.setItem("app-hidden-at", String(NOW));
    await runScript();
    expect(isPageHidden()).toBe(true);
  });

  it("leaves the page visible while unlocked", async () => {
    localStorage.setItem("app-lock", "1");
    sessionStorage.setItem("app-unlocked", "1");
    await runScript();
    expect(isPageHidden()).toBe(false);
  });

  it("leaves the page visible when the lock is off", async () => {
    await runScript();
    expect(isPageHidden()).toBe(false);
  });

  it("leaves the page visible in a browser", async () => {
    matchingQueries = [];
    localStorage.setItem("app-lock", "1");
    await runScript();
    expect(isPageHidden()).toBe(false);
  });
});
