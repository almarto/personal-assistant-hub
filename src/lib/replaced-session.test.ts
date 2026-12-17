import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { username } from "better-auth/plugins";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { REPLACED_SESSION_GRACE_MS, replacedSession } from "./replaced-session";
import { SESSION_OPTIONS } from "./session-options";

const ORIGIN = "http://localhost:3000";
const PASSWORD = "a-Passw0rd!";
const DAY_MS = 24 * 60 * 60 * 1000;

interface StoredSession {
  token: string;
  expiresAt: Date;
}

const database = {
  user: [],
  session: [] as StoredSession[],
  account: [],
  verification: [],
};

const auth = betterAuth({
  baseURL: ORIGIN,
  secret: "a-secret-used-only-in-these-tests",
  database: memoryAdapter(database),
  emailAndPassword: { enabled: true },
  session: SESSION_OPTIONS,
  plugins: [username(), replacedSession()],
});

async function signIn(cookie?: string): Promise<string> {
  const response = await auth.handler(
    new Request(`${ORIGIN}/api/auth/sign-in/username`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: ORIGIN,
        ...(cookie && { cookie }),
      },
      body: JSON.stringify({ username: "someone", password: PASSWORD }),
    })
  );
  expect(response.status).toBe(200);
  return response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
}

/** Right after signing in, the newest session is the one just created. */
function newestToken(): string {
  return database.session[database.session.length - 1].token;
}

function storedSession(token: string): StoredSession | undefined {
  return database.session.find((session) => session.token === token);
}

describe("replacedSession", () => {
  let cookie: string;
  let token: string;

  beforeEach(async () => {
    database.user.length = 0;
    database.session.length = 0;
    database.account.length = 0;
    await auth.api.signUpEmail({
      body: {
        email: "user@example.com",
        password: PASSWORD,
        name: "User",
        username: "someone",
      },
    });
    database.session.length = 0;
    cookie = await signIn();
    token = newestToken();
  });

  it("expires the replaced session within a minute", async () => {
    await signIn(cookie);
    expect(storedSession(token)?.expiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + REPLACED_SESSION_GRACE_MS
    );
    expect(storedSession(newestToken())?.expiresAt.getTime()).toBeGreaterThan(
      Date.now() + 29 * DAY_MS
    );
  });

  it("keeps the old cookie working during that minute", async () => {
    await signIn(cookie);
    const response = await auth.handler(
      new Request(`${ORIGIN}/api/auth/get-session`, { headers: { cookie } })
    );
    expect((await response.json())?.user.email).toBe("user@example.com");
    // Renewing it would bring the old cookie back over the new one.
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(storedSession(token)?.expiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + REPLACED_SESSION_GRACE_MS
    );
  });

  it("still renews a session in use", async () => {
    const current = storedSession(token);
    if (!current) throw new Error("The first session was not stored");
    current.expiresAt = new Date(Date.now() + 10 * DAY_MS);
    await auth.handler(
      new Request(`${ORIGIN}/api/auth/get-session`, { headers: { cookie } })
    );
    expect(storedSession(token)?.expiresAt.getTime()).toBeGreaterThan(
      Date.now() + 29 * DAY_MS
    );
  });

  it("signs in even if retiring the old session fails", async () => {
    const { internalAdapter, logger } = await auth.$context;
    const logError = vi.spyOn(logger, "error").mockImplementation(() => {});
    const update = vi
      .spyOn(internalAdapter, "updateSession")
      .mockRejectedValue(new Error("database down"));
    try {
      expect(await signIn(cookie)).toContain("session_token");
      expect(update).toHaveBeenCalled();
      expect(logError).toHaveBeenCalled();
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("leaves sessions of other devices alone", async () => {
    await signIn();
    expect(storedSession(token)?.expiresAt.getTime()).toBeGreaterThan(
      Date.now() + 29 * DAY_MS
    );
  });

  it("deletes the user's expired sessions", async () => {
    const expired = storedSession(token);
    if (!expired) throw new Error("The first session was not stored");
    expired.expiresAt = new Date(Date.now() - DAY_MS);
    await signIn();
    expect(storedSession(token)).toBeUndefined();
  });
});
