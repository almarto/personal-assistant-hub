import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    signIn: { passkey: vi.fn(), username: vi.fn() },
    passkey: { addPasskey: vi.fn(), deletePasskey: vi.fn() },
  },
}));

import { authClient } from "@/lib/auth-client";

import { checkPasskey, confirmPassword, passkeyStatus } from "./passkeys";

const CANCELLED = { data: null, error: { code: "AUTH_CANCELLED" } } as never;

describe("passkeyStatus", () => {
  it.each([
    ["AUTH_CANCELLED", "cancelled"],
    ["ERROR_CEREMONY_ABORTED", "cancelled"],
    ["ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY", "cancelled"],
    ["SESSION_NOT_FRESH", "password-required"],
    ["PASSKEY_NOT_FOUND", "unknown-passkey"],
    ["ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED", "already-added"],
    ["INVALID_USERNAME_OR_PASSWORD", "wrong-password"],
    ["SOMETHING_ELSE", "failed"],
  ])("maps %s to %s", (code, status) => {
    expect(passkeyStatus({ code })).toBe(status);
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
    expect(await checkPasskey()).toEqual({ status: "failed" });
  });

  it("reports a connection lost after Face ID as failed", async () => {
    vi.mocked(authClient.signIn.passkey).mockImplementation(async (options) => {
      await options?.fetchOptions?.onRequest?.({} as never);
      return CANCELLED;
    });
    expect(await checkPasskey()).toEqual({ status: "failed" });
  });

  it("reports closing Face ID as cancelled", async () => {
    vi.mocked(authClient.signIn.passkey).mockResolvedValue(CANCELLED);
    expect(await checkPasskey()).toEqual({ status: "cancelled" });
  });

  it("tells who signed in", async () => {
    vi.mocked(authClient.signIn.passkey).mockResolvedValue({
      data: { user: { id: "user-1" } },
      error: null,
    } as never);
    expect(await checkPasskey()).toEqual({ status: "ok", userId: "user-1" });
  });

  it("reports a wrong password", async () => {
    vi.mocked(authClient.signIn.username).mockResolvedValue({
      data: null,
      error: { code: "INVALID_USERNAME_OR_PASSWORD" },
    } as never);
    expect(await confirmPassword("someone", "nope")).toEqual({
      status: "wrong-password",
    });
  });
});
