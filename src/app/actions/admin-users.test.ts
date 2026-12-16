import { beforeEach, describe, expect, it, vi } from "vitest";

const { database } = vi.hoisted(() => ({
  database: {
    user: [] as { id: string }[],
    session: [] as { userId: string }[],
    account: [],
    verification: [],
  },
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/auth-guards", () => ({ requireAdmin: vi.fn() }));
vi.mock("@/lib/services/email", () => ({ emailService: {} }));
vi.mock("@/lib/services/user-roles", () => ({ assignAppRole: vi.fn() }));
vi.mock("@/lib/db", () => ({ query: vi.fn() }));
vi.mock("@/lib/auth", async () => {
  const { betterAuth } = await import("better-auth");
  const { memoryAdapter } = await import("better-auth/adapters/memory");
  return {
    auth: betterAuth({
      baseURL: "http://localhost:3000",
      secret: "a-secret-used-only-in-these-tests",
      database: memoryAdapter(database),
      emailAndPassword: { enabled: true },
    }),
  };
});

import { auth } from "@/lib/auth";
import { query } from "@/lib/db";

import { resetPasswordWithToken } from "./admin-users";

const EMAIL = "user@example.com";
const NEW_PASSWORD = "a-New-Passw0rd!";

async function signUp(email: string): Promise<string> {
  const { user } = await auth.api.signUpEmail({
    body: { email, password: "an-Old-Passw0rd!", name: "User" },
  });
  return user.id;
}

describe("resetPasswordWithToken", () => {
  let userId: string;
  let otherUserId: string;

  beforeEach(async () => {
    database.user.length = 0;
    database.session.length = 0;
    database.account.length = 0;
    userId = await signUp(EMAIL);
    otherUserId = await signUp("other@example.com");
    vi.mocked(query).mockReset();
    vi.mocked(query).mockResolvedValue({ rows: [{ id: userId }] } as never);
  });

  it("changes the password and ends only that user's sessions", async () => {
    const result = await resetPasswordWithToken(EMAIL, "123456", NEW_PASSWORD);

    expect(result).toEqual({ success: true });
    expect(database.session.map((session) => session.userId)).toEqual([
      otherUserId,
    ]);
    await expect(
      auth.api.signInEmail({ body: { email: EMAIL, password: NEW_PASSWORD } })
    ).resolves.toMatchObject({ user: { id: userId } });
  });

  it("keeps the sessions when the code is wrong", async () => {
    vi.mocked(query).mockResolvedValue({ rows: [] } as never);

    const result = await resetPasswordWithToken(EMAIL, "000000", NEW_PASSWORD);

    expect(result.success).toBe(false);
    expect(database.session).toHaveLength(2);
  });
});
