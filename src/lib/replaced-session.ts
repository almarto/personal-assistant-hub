import type { BetterAuthPlugin } from "better-auth";
import {
  createAuthMiddleware,
  setShouldSkipSessionRefresh,
} from "better-auth/api";

/**
 * How long a replaced session keeps working. Ending it at once would log the
 * user out: a session check already on its way with the old cookie would find
 * nothing and clear the new cookie.
 */
export const REPLACED_SESSION_GRACE_MS = 60_000;

/** Admin impersonation is left out because it returns to the first session. */
const SIGN_IN_PATHS = ["/sign-in/username", "/passkey/verify-authentication"];

function isEnding(expiresAt: Date): boolean {
  return expiresAt.getTime() - Date.now() <= REPLACED_SESSION_GRACE_MS;
}

/**
 * Unlocking the app signs in again, several times a day. This retires the
 * session that each sign-in replaces, so they don't pile up for 30 days.
 */
export function replacedSession() {
  return {
    id: "replaced-session",
    hooks: {
      before: [
        {
          // Any endpoint that reads the session can also renew it.
          matcher: () => true,
          handler: createAuthMiddleware(async (ctx) => {
            if (ctx.query?.disableRefresh) return;
            const { authCookies, secret, internalAdapter } = ctx.context;
            const token = await ctx.getSignedCookie(
              authCookies.sessionToken.name,
              secret
            );
            if (!token) return;

            // So close to expiring, a session looks overdue for renewal. That
            // would revive a replaced one and bring its cookie back.
            const stored = await internalAdapter.findSession(token);
            if (stored && isEnding(stored.session.expiresAt)) {
              await setShouldSkipSessionRefresh(true);
            }
          }),
        },
      ],
      after: [
        {
          matcher: ({ path }) => !!path && SIGN_IN_PATHS.includes(path),
          handler: createAuthMiddleware(async (ctx) => {
            const {
              newSession,
              authCookies,
              secret,
              internalAdapter,
              adapter,
              logger,
            } = ctx.context;
            if (!newSession) return;

            // The user is already signed in, so failing here must not undo it.
            try {
              const now = Date.now();
              const oldToken = await ctx.getSignedCookie(
                authCookies.sessionToken.name,
                secret
              );
              if (oldToken && oldToken !== newSession.session.token) {
                await internalAdapter.updateSession(oldToken, {
                  expiresAt: new Date(now + REPLACED_SESSION_GRACE_MS),
                });
              }
              await adapter.deleteMany({
                model: "session",
                where: [
                  { field: "userId", value: newSession.user.id },
                  { field: "expiresAt", operator: "lt", value: new Date(now) },
                ],
              });
            } catch (error) {
              logger.error("Retiring the replaced session failed:", error);
            }
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
