import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("NOT_FOUND");
  }),
}));
vi.mock("@/i18n/routing", () => ({
  redirect: vi.fn(({ href }) => {
    throw new Error(`REDIRECT:${href.pathname}:${href.query.callbackUrl}`);
  }),
}));
vi.mock("@/lib/auth-guards", () => ({
  requireTripAccess: vi.fn(),
  TripAccessDeniedError: class extends Error {},
}));
vi.mock("@/lib/session", () => ({ getSession: vi.fn() }));
vi.mock("@/systemUI/components/PageLayout/PageLayout", () => ({
  PageLayout: () => null,
}));

import { requireTripAccess, TripAccessDeniedError } from "@/lib/auth-guards";
import { getSession } from "@/lib/session";

import TripLayout from "./layout";

function openTrip() {
  const params = Promise.resolve({ locale: "es", id: "trip-1" });
  return TripLayout({ children: null, params });
}

describe("TripLayout", () => {
  beforeEach(() => {
    vi.mocked(requireTripAccess).mockReset();
    vi.mocked(requireTripAccess).mockRejectedValue(new TripAccessDeniedError());
  });

  it("asks a signed-out visitor to sign in", async () => {
    vi.mocked(getSession).mockResolvedValue(null);
    await expect(openTrip()).rejects.toThrow("REDIRECT:/auth/signin:/trips/trip-1");
  });

  it("shows a 404 to a signed-in user without access", async () => {
    vi.mocked(getSession).mockResolvedValue({ user: { id: "user-1" } } as never);
    await expect(openTrip()).rejects.toThrow("NOT_FOUND");
  });

  it("does not hide other errors", async () => {
    vi.mocked(requireTripAccess).mockRejectedValue(new Error("database down"));
    await expect(openTrip()).rejects.toThrow("database down");
  });

  it.each([
    [{ type: "guest", participantId: "p-1" }, false],
    [{ type: "participant", userId: "user-1", participantId: "p-1" }, true],
    [{ type: "admin", userId: "user-1", participantId: null }, true],
  ] as const)("tells the page whether %o has an account", async (access, hasAccount) => {
    vi.mocked(requireTripAccess).mockResolvedValue(access);
    expect((await openTrip()).props).toMatchObject({ hasAccount });
  });
});
