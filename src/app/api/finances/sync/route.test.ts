import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/routing", () => ({ routing: { defaultLocale: "es" } }));
vi.mock("@/lib/services/email", () => ({
  emailService: { sendEmail: vi.fn() },
}));
vi.mock("@/lib/services/finances/config", () => ({
  getEnableBankingConfig: vi.fn(() => ({ appId: "app-1" })),
}));
vi.mock("@/lib/services/finances/client", () => ({
  createBankingClient: vi.fn(),
}));
vi.mock("@/lib/services/finances/sync-all", () => ({
  syncAllConnections: vi.fn(),
}));
vi.mock("@/lib/services/finances/consent-reminders", () => ({
  sendConsentReminders: vi.fn(),
}));

import { sendConsentReminders } from "@/lib/services/finances/consent-reminders";
import { syncAllConnections } from "@/lib/services/finances/sync-all";

import { GET } from "./route";

const syncAllMock = vi.mocked(syncAllConnections);
const remindMock = vi.mocked(sendConsentReminders);

function call(authorization?: string) {
  return GET(
    new Request("https://app.example.com/api/finances/sync", {
      headers: authorization ? { authorization } : {},
    })
  );
}

describe("GET /api/finances/sync", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("CRON_SECRET", "test-secret");
    vi.stubEnv("BETTER_AUTH_URL", "https://app.example.com");
    syncAllMock.mockResolvedValue({ synced: 2, failed: 1 });
    remindMock.mockResolvedValue(1);
  });
  afterEach(() => vi.unstubAllEnvs());

  it.each([undefined, "Bearer wrong", "test-secret"])(
    "rejects the authorization header %s",
    async (authorization) => {
      expect((await call(authorization)).status).toBe(401);
      expect(syncAllMock).not.toHaveBeenCalled();
    }
  );

  it("rejects every call when the secret is not configured", async () => {
    vi.stubEnv("CRON_SECRET", "");

    expect((await call("Bearer ")).status).toBe(401);
    expect((await call("Bearer undefined")).status).toBe(401);
    expect(syncAllMock).not.toHaveBeenCalled();
  });

  it("runs the sync and reports the counts", async () => {
    const response = await call("Bearer test-secret");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      synced: 2,
      failed: 1,
      reminded: 1,
    });
    expect(syncAllMock).toHaveBeenCalledWith(
      expect.objectContaining({
        financesUrl: "https://app.example.com/es/finances",
      })
    );
  });

  it("still syncs when the reminders fail", async () => {
    remindMock.mockRejectedValue(new Error("db down"));

    const response = await call("Bearer test-secret");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      synced: 2,
      failed: 1,
      reminded: 0,
    });
  });

  it("answers 500 when the job cannot run", async () => {
    syncAllMock.mockRejectedValue(new Error("db down"));

    expect((await call("Bearer test-secret")).status).toBe(500);
  });
});
