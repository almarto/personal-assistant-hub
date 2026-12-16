import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./connections", () => ({
  listConsentRemindersDue: vi.fn(),
  markConsentReminderSent: vi.fn(),
}));

import type { IEmailService } from "@/lib/services/email/types";

import {
  listConsentRemindersDue,
  markConsentReminderSent,
} from "./connections";
import { sendConsentReminders } from "./consent-reminders";

const listMock = vi.mocked(listConsentRemindersDue);
const markMock = vi.mocked(markConsentReminderSent);
const sendEmailMock = vi.fn<IEmailService["sendEmail"]>();

const NOW = new Date("2026-12-15T06:00:00Z");
const BBVA = {
  id: "c-1",
  aspspName: "BBVA",
  userEmail: "ana@example.com",
  // Already the 21st in Madrid.
  validUntil: new Date("2026-12-20T23:30:00Z"),
};
const TRIODOS = {
  id: "c-2",
  aspspName: "Triodos Bank",
  userEmail: "luis@example.com",
  validUntil: new Date("2026-12-10T12:00:00Z"),
};

function run() {
  return sendConsentReminders({
    emailService: { sendEmail: sendEmailMock },
    financesUrl: "https://app.example.com/es/finances",
    now: NOW,
  });
}

describe("sendConsentReminders", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    sendEmailMock.mockResolvedValue({ success: true });
  });

  it("tells the owner when the consent ends, with a link to the bank", async () => {
    listMock.mockResolvedValue([BBVA]);

    expect(await run()).toBe(1);

    const email = sendEmailMock.mock.calls[0][0];
    expect(email.to).toBe("ana@example.com");
    expect(email.subject).toBe("Finanzas: el permiso de BBVA caduca pronto");
    expect(email.text).toContain("21 de diciembre de 2026");
    expect(email.text).toContain("https://app.example.com/es/finances/c-1");
    expect(markMock).toHaveBeenCalledExactlyOnceWith("c-1", NOW);
  });

  it("says so when the consent has already expired", async () => {
    listMock.mockResolvedValue([TRIODOS]);

    await run();

    expect(sendEmailMock.mock.calls[0][0].subject).toBe(
      "Finanzas: el permiso de Triodos Bank ha caducado"
    );
  });

  it("leaves a reminder due when it cannot be sent, and carries on", async () => {
    listMock.mockResolvedValue([BBVA, TRIODOS]);
    sendEmailMock.mockResolvedValueOnce({ success: false, error: "down" });

    expect(await run()).toBe(1);

    expect(markMock).toHaveBeenCalledExactlyOnceWith("c-2", NOW);
  });

  it("carries on after an unexpected error", async () => {
    listMock.mockResolvedValue([BBVA, TRIODOS]);
    sendEmailMock.mockRejectedValueOnce(new Error("boom"));

    expect(await run()).toBe(1);
  });
});
