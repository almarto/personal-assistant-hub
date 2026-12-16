import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./session-end", () => ({ isLoggingOut: vi.fn(() => false) }));

import {
  clearLastPage,
  pathToResume,
  RESUME_WINDOW_MS,
  saveLastPage,
  takePathToResume,
} from "./last-page";
import { isLoggingOut } from "./session-end";

const NOW = 1_800_000_000_000;
const HOUR_MS = 60 * 60 * 1000;

function saved(path: unknown, leftAt: unknown = NOW - HOUR_MS): string {
  return JSON.stringify({ path, leftAt });
}

const LAUNCH = {
  stored: saved("/finances"),
  now: NOW,
  currentPath: "/",
  isInstalled: true,
  hasStarted: false,
};

describe("pathToResume", () => {
  it("returns to a page used an hour ago", () => {
    expect(pathToResume(LAUNCH)).toBe("/finances");
  });

  it("remembers the page for 12 hours", () => {
    expect(RESUME_WINDOW_MS).toBe(12 * HOUR_MS);
    const justInTime = saved("/finances", NOW - RESUME_WINDOW_MS + 1);
    expect(pathToResume({ ...LAUNCH, stored: justInTime })).toBe("/finances");
  });

  it.each([
    ["it was left 12 hours ago", { stored: saved("/finances", NOW - RESUME_WINDOW_MS) }],
    ["it was left in the future", { stored: saved("/finances", NOW + 1) }],
    ["the app was already running", { hasStarted: true }],
    ["the app is open in a browser", { isInstalled: false }],
    ["another page was opened", { currentPath: "/baby" }],
    ["nothing is saved", { stored: null }],
    ["the saved value is not JSON", { stored: "{broken" }],
    ["the saved value is null", { stored: "null" }],
    ["the path is not text", { stored: saved(1) }],
    ["the time is not a number", { stored: saved("/finances", "yesterday") }],
    ["home was the last page", { stored: saved("/") }],
    ["the path leads to another site", { stored: saved("//evil.com") }],
    ["the path is a full address", { stored: saved("https://evil.com") }],
  ])("stays at home when %s", (_, change) => {
    expect(pathToResume({ ...LAUNCH, ...change })).toBeNull();
  });
});

describe("the saved page", () => {
  function fakeStorage() {
    const values = new Map<string, string>();
    return {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
      removeItem: (key: string) => void values.delete(key),
    };
  }

  /** iOS closes the app: only `localStorage` survives. */
  function closeApp() {
    vi.stubGlobal("sessionStorage", fakeStorage());
  }

  beforeEach(() => {
    vi.mocked(isLoggingOut).mockReturnValue(false);
    vi.stubGlobal("localStorage", fakeStorage());
    closeApp();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("is reopened after the app was closed", () => {
    saveLastPage("/finances", NOW);
    expect(takePathToResume("/", true, NOW + HOUR_MS)).toBe("/finances");
  });

  it("is not reopened when going home in a running app", () => {
    takePathToResume("/finances", true, NOW);
    saveLastPage("/finances", NOW);
    expect(takePathToResume("/", true, NOW)).toBeNull();
  });

  it("is used once, so a page that fails is not opened again", () => {
    saveLastPage("/trips/deleted", NOW);
    takePathToResume("/", true, NOW);
    closeApp();
    expect(takePathToResume("/", true, NOW)).toBeNull();
  });

  it("is not saved while logging out", () => {
    vi.mocked(isLoggingOut).mockReturnValue(true);
    saveLastPage("/finances", NOW);
    expect(takePathToResume("/", true, NOW)).toBeNull();
  });

  it("is forgotten when cleared", () => {
    saveLastPage("/finances", NOW);
    clearLastPage();
    expect(takePathToResume("/", true, NOW)).toBeNull();
  });
});
