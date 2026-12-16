import { createHash, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";

import { routing } from "@/i18n/routing";
import { emailService } from "@/lib/services/email";
import { createBankingClient } from "@/lib/services/finances/client";
import { getEnableBankingConfig } from "@/lib/services/finances/config";
import { sendConsentReminders } from "@/lib/services/finances/consent-reminders";
import { syncAllConnections } from "@/lib/services/finances/sync-all";

export const maxDuration = 300;

function sha256(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/** Vercel Cron sends `CRON_SECRET` as a bearer token. */
function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error("CRON_SECRET is not configured; rejecting the sync");
    return false;
  }
  const header = request.headers.get("authorization") ?? "";
  return timingSafeEqual(sha256(header), sha256(`Bearer ${secret}`));
}

/** A failure here must not stop the sync. */
async function remind(financesUrl: string, now: Date): Promise<number> {
  try {
    return await sendConsentReminders({ emailService, financesUrl, now });
  } catch (error) {
    console.error("Sending consent reminders failed:", error);
    return 0;
  }
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const origin = process.env.BETTER_AUTH_URL ?? new URL(request.url).origin;
  const financesUrl = `${origin}/${routing.defaultLocale}/finances`;
  const now = new Date();
  const reminded = await remind(financesUrl, now);
  try {
    const result = await syncAllConnections({
      client: createBankingClient(getEnableBankingConfig()),
      emailService,
      financesUrl,
      now,
    });
    return NextResponse.json({ ...result, reminded });
  } catch (error) {
    console.error("Scheduled bank sync failed:", error);
    return NextResponse.json({ error: "Sync failed" }, { status: 500 });
  }
}
