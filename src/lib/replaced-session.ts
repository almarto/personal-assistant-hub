import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";

/**
 * How long a replaced session keeps working. Ending it at once would log the
 * user out: a session check already on its way with the old cookie would find
 * nothing and clear the new cookie.
 */
export const REPLACED_SESSION_GRACE_MS = 60_000;

/** Admin impersonation is left out because it returns to the first session. */
const SIGN_IN_PATHS = ["/sign-in/username", "/passkey/verify-authentication"];

/**
 * Unlocking the app signs in again, several times a day. This retires the
 * session that each sign-in replaces, so they don't pile up for 30 days.
 */
export function replacedSession() {
  return {
    id: "replaced-session",
    hooks: {
      after: [
        {
          matcher: ({ path }) => !!path && SIGN_IN_PATHS.includes(path),
          handler: createAuthMiddleware(async (ctx) => {
            const { newSession, authCookies, secret, internalAdapter, adapter } =
              ctx.context;
            if (!newSession) return;

            const now = Date.now();
            await adapter.deleteMany({
              model: "session",
              where: [
                { field: "userId", value: newSession.user.id },
                { field: "expiresAt", operator: "lt", value: new Date(now) },
              ],
            });

            const oldToken = await ctx.getSignedCookie(
              authCookies.sessionToken.name,
              secret
            );
            if (!oldToken || oldToken === newSession.session.token) return;
            await internalAdapter.updateSession(oldToken, {
              expiresAt: new Date(now + REPLACED_SESSION_GRACE_MS),
            });
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
