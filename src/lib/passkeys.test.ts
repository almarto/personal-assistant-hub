import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    signIn: { passkey: vi.fn(), username: vi.fn() },
    passkey: { addPasskey: vi.fn(), deletePasskey: vi.fn() },
  },
}));

import { authClient } from "@/lib/auth-client";

import { checkPasskey, confirmPassword, passkeyStatus } from "./passkeys";

describe("passkeyStatus", () => {
  it.each([
    [null, "ok"],
    ["AUTH_CANCELLED", "cancelled"],
    ["ERROR_CEREMONY_ABORTED", "cancelled"],
    ["ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY", "cancelled"],
    ["SESSION_NOT_FRESH", "password-required"],
    ["PASSKEY_NOT_FOUND", "unknown-passkey"],
    ["ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED", "already-added"],
    ["INVALID_USERNAME_OR_PASSWORD", "wrong-password"],
    ["SOMETHING_ELSE", "failed"],
  ])("maps %s to %s", (code, status) => {
    expect(passkeyStatus(code ? { code } : null)).toBe(status);
  });

  it("treats an error without a code as failed", () => {
    expect(passkeyStatus({})).toBe("failed");
  });
});

describe("passkey operations", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("reports a lost connection as failed", async () => {
    vi.mocked(authClient.signIn.passkey).mockRejectedValue(
      new TypeError("Failed to fetch")
    );
    expect(await checkPasskey()).toBe("failed");
  });

  it("reports a wrong password", async () => {
    vi.mocked(authClient.signIn.username).mockResolvedValue({
      data: null,
      error: { code: "INVALID_USERNAME_OR_PASSWORD" },
    } as never);
    expect(await confirmPassword("someone", "nope")).toBe("wrong-password");
  });
});
