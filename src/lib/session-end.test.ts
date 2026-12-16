import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./last-page", () => ({ clearLastPage: vi.fn() }));

import { clearLastPage } from "./last-page";
import {
  goToSignIn,
  hasNoSession,
  isLoggingOut,
  isSessionGone,
  logOut,
  signInPath,
} from "./session-end";

describe("hasNoSession", () => {
  it.each([
    ["an empty answer", { data: null, error: null }, true],
    ["a 401", { data: null, error: { status: 401 } }, true],
    ["a session", { data: { user: {} }, error: null }, false],
    ["a server error", { data: null, error: { status: 500 } }, false],
    ["a lost connection", { data: null, error: {} }, false],
  ])("handles %s", (_, result, expected) => {
    expect(hasNoSession(result)).toBe(expected);
  });
});

describe("isSessionGone", () => {
  it.each([
    ["no session", { data: null, error: null }, true],
    ["a 401", { data: null, error: { status: 401 } }, true],
    ["a session", { data: { user: {} }, error: null }, false],
    ["a server error", { data: null, error: { status: 500 } }, false],
  ])("handles %s", async (_, result, expected) => {
    expect(await isSessionGone(async () => result)).toBe(expected);
  });

  it("does not treat a lost connection as a missing session", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new TypeError("Failed to fetch");

    expect(await isSessionGone(() => Promise.reject(error))).toBe(false);
    expect(logged).toHaveBeenCalledWith(expect.any(String), error);

    logged.mockRestore();
  });
});

describe("signInPath", () => {
  it("returns to the same page, without its locale", () => {
    expect(signInPath("/es/baby/1", "?a=b")).toBe(
      "/es/auth/signin?callbackUrl=%2Fbaby%2F1%3Fa%3Db"
    );
  });

  it("returns home from the locale's root", () => {
    expect(signInPath("/en", "")).toBe("/en/auth/signin?callbackUrl=%2F");
  });
});

describe("goToSignIn", () => {
  const replace = vi.fn();

  function openPage(pathname: string) {
    vi.stubGlobal("window", { location: { pathname, search: "", replace } });
  }

  beforeEach(() => {
    replace.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("leaves the page for the sign-in page", () => {
    openPage("/es/inventory");
    goToSignIn();
    expect(replace).toHaveBeenCalledWith(
      "/es/auth/signin?callbackUrl=%2Finventory"
    );
  });

  it("does nothing on the sign-in page itself", () => {
    openPage("/es/auth/signin");
    goToSignIn();
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("logOut", () => {
  const assign = vi.fn();
  const replace = vi.fn();
  const reload = vi.fn();
  const addEventListener = vi.fn();

  beforeEach(() => {
    assign.mockReset();
    addEventListener.mockReset();
    vi.mocked(clearLastPage).mockReset();
    vi.stubGlobal("window", {
      addEventListener,
      location: { pathname: "/es/inventory", search: "", assign, replace, reload },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("stays put when signing out fails", async () => {
    await logOut(async () => ({ error: { status: 500 } }));

    expect(assign).not.toHaveBeenCalled();
    expect(clearLastPage).not.toHaveBeenCalled();
    expect(isLoggingOut()).toBe(false);
  });

  it("stays put when signing out cannot be requested", async () => {
    const offline = new TypeError("Failed to fetch");

    await expect(logOut(() => Promise.reject(offline))).rejects.toBe(offline);

    expect(assign).not.toHaveBeenCalled();
    expect(isLoggingOut()).toBe(false);
  });

  // From here on: a successful logout leaves the flag on until the page reloads.
  it("is marked as intentional, forgets the last page and loads home", async () => {
    let duringSignOut = false;

    await logOut(async () => {
      duringSignOut = isLoggingOut();
      return { error: null };
    });

    expect(duringSignOut).toBe(true);
    expect(isLoggingOut()).toBe(true);
    expect(clearLastPage).toHaveBeenCalledTimes(1);
    expect(assign).toHaveBeenCalledWith("/");
  });

  it("is not replaced by the sign-in page when a request gets a 401", async () => {
    await logOut(async () => ({ error: null }));
    goToSignIn();
    expect(replace).not.toHaveBeenCalled();
  });

  it("reloads a page that the browser brings back from memory", async () => {
    await logOut(async () => ({ error: null }));
    const [type, onPageShow] = addEventListener.mock.calls[0];
    expect(type).toBe("pageshow");

    onPageShow({ persisted: false });
    expect(reload).not.toHaveBeenCalled();

    onPageShow({ persisted: true });
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
