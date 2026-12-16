import { NextResponse } from "next/server";

import { resolveParticipantByToken } from "@/lib/services/trips";
import { getSession } from "@/lib/session";
import { guestCookieName } from "@/lib/trip-guest-cookie";

/**
 * One year. The token does not expire and is checked on every visit, so
 * removing the participant still ends access at once.
 */
const GUEST_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export async function GET(
  req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  let participant;
  try {
    participant = await resolveParticipantByToken(token);
  } catch {
    return NextResponse.redirect(new URL("/es", req.url));
  }

  const tripPath = `/trips/${participant.trip_id}`;

  if (participant.user_id) {
    const session = await getSession();
    if (session?.user.id === participant.user_id) {
      return NextResponse.redirect(new URL(`/es${tripPath}`, req.url));
    }
    return NextResponse.redirect(
      new URL(`/es/auth/signin?callbackUrl=${encodeURIComponent(tripPath)}`, req.url)
    );
  }

  const response = NextResponse.redirect(new URL(`/es${tripPath}`, req.url));
  response.cookies.set(guestCookieName(participant.trip_id), participant.invite_token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: GUEST_COOKIE_MAX_AGE_SECONDS,
  });
  return response;
}
