import { beforeEach, describe, expect, it, vi } from "vitest";

const DAY_MS = 24 * 60 * 60 * 1000;
const EMAIL = "user@example.com";
const ORIGIN = "http://localhost:3000";

interface StoredSession {
  expiresAt: Date;
}

const { database, request } = vi.hoisted(() => ({
  database: {
    user: [],
    session: [] as { expiresAt: Date }[],
    account: [],
    verification: [],
  },
  request: { headers: new Headers() },
}));

vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("@/lib/auth", async () => {
  const { betterAuth } = await import("better-auth");
  const { memoryAdapter } = await import("better-auth/adapters/memory");
  const { SESSION_OPTIONS } = await import("./session-options");
  return {
    auth: betterAuth({
      baseURL: "http://localhost:3000",
      secret: "a-secret-used-only-in-these-tests",
      database: memoryAdapter(database),
      emailAndPassword: { enabled: true },
      session: SESSION_OPTIONS,
    }),
  };
});

import { auth } from "@/lib/auth";

import { getSession } from "./session";

function storedSession(): StoredSession {
  return database.session[0];
}

describe("getSession", () => {
  let expiresAtBefore: Date;

  beforeEach(async () => {
    database.user.length = 0;
    database.session.length = 0;
    database.account.length = 0;

    const signUp = await auth.api.signUpEmail({
      body: { email: EMAIL, password: "a-Passw0rd!", name: "User" },
      asResponse: true,
    });
    const cookie = signUp.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
    request.headers = new Headers({ cookie });

    // Last renewed two days ago, so it is due for renewal.
    expiresAtBefore = new Date(Date.now() + 28 * DAY_MS);
    storedSession().expiresAt = expiresAtBefore;
  });

  it("leaves renewal to the browser", async () => {
    expect((await getSession())?.user.email).toBe(EMAIL);
    expect(storedSession().expiresAt).toEqual(expiresAtBefore);
  });

  it("sends a 30-day cookie on the browser's check after a server read", async () => {
    await getSession();

    const response = await auth.handler(
      new Request(`${ORIGIN}/api/auth/get-session`, { headers: request.headers })
    );

    expect(response.headers.get("set-cookie")).toContain("Max-Age=2592000");
  });
});
