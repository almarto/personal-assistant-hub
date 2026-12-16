import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
  cookies: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: vi.fn() } },
}));
vi.mock("@/lib/db", () => ({ query: vi.fn() }));
vi.mock("@/lib/services/user-roles", () => ({ userHasAppRole: vi.fn() }));
vi.mock("@/lib/services/wellness/families", () => ({
  getFamilyIdForUser: vi.fn(),
}));

import { cookies } from "next/headers";

import { auth } from "@/lib/auth";
import { query } from "@/lib/db";
import { userHasAppRole } from "@/lib/services/user-roles";

import { requireFinances, requireTripAccess } from "./auth-guards";

const getSessionMock = vi.mocked(auth.api.getSession);
const userHasAppRoleMock = vi.mocked(userHasAppRole);

const SESSION = { user: { id: "user-1", role: "user" } };

describe("requireFinances", () => {
  beforeEach(() => {
    getSessionMock.mockReset();
    userHasAppRoleMock.mockReset();
  });

  it("rejects when there is no session", async () => {
    getSessionMock.mockResolvedValue(null);

    await expect(requireFinances()).rejects.toThrow(
      "Unauthorized: Authentication required"
    );
  });

  it("rejects a signed-in user without the finances role", async () => {
    getSessionMock.mockResolvedValue(SESSION as never);
    userHasAppRoleMock.mockResolvedValue(false);

    await expect(requireFinances()).rejects.toThrow(
      "Unauthorized: finances role required"
    );
    expect(userHasAppRoleMock).toHaveBeenCalledWith(
      "user-1",
      "user",
      "finances"
    );
  });

  it("resolves to the session when the user has access", async () => {
    getSessionMock.mockResolvedValue(SESSION as never);
    userHasAppRoleMock.mockResolvedValue(true);

    await expect(requireFinances()).resolves.toBe(SESSION);
  });
});

describe("requireTripAccess", () => {
  function withGuestCookie(token: string | undefined) {
    const get = () => (token ? { value: token } : undefined);
    vi.mocked(cookies).mockResolvedValue({ get } as never);
  }

  beforeEach(() => {
    getSessionMock.mockReset();
    getSessionMock.mockResolvedValue(null);
    vi.mocked(query).mockReset();
  });

  it("asks a visitor without a session or an invitation to sign in", async () => {
    withGuestCookie(undefined);

    await expect(requireTripAccess("trip-1")).rejects.toThrow("Sign-in required");
  });

  it("lets a guest in without a session", async () => {
    withGuestCookie("token-1");
    vi.mocked(query).mockResolvedValue({ rows: [{ id: "participant-1" }] } as never);

    await expect(requireTripAccess("trip-1")).resolves.toEqual({
      type: "guest",
      participantId: "participant-1",
    });
  });

  it("stops accepting the invitation once it belongs to an account", async () => {
    withGuestCookie("token-1");
    // The participant is linked, so only a query that ignores that finds it.
    vi.mocked(query).mockImplementation(async (text) => {
      const skipsLinked = String(text).includes("user_id IS NULL");
      return { rows: skipsLinked ? [] : [{ id: "participant-1" }] } as never;
    });

    await expect(requireTripAccess("trip-1")).rejects.toThrow("Sign-in required");
  });
});
