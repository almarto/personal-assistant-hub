import { passkey } from "@better-auth/passkey";
import { APIError, betterAuth, type BetterAuthPlugin } from "better-auth";
import { admin,username } from "better-auth/plugins";

import { pool } from "@/lib/db";
import { nameFromContext } from "@/lib/passkey-name";
import { requireSameUser } from "@/lib/passkey-owner";
import { passkeySite } from "@/lib/passkey-site";
import { replacedSession } from "@/lib/replaced-session";
import { SESSION_OPTIONS } from "@/lib/session-options";
import { isStrongPassword } from "@/lib/utils/password";

const passwordValidator = {
  id: "password-validator",
  hooks: {
    before: [
      {
        matcher: (context: { path?: string }) =>
          context.path === "/sign-up/email" ||
          context.path === "/admin/create-user" ||
          context.path === "/admin/set-user-password",
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        handler: async (ctx: any) => {
          const body = ctx.body;
          if (!body) return { context: ctx };
          const password = body.password || body.newPassword;
          if (password) {
            if (!isStrongPassword(password)) {
              throw new APIError("BAD_REQUEST", {
                message: "PASSWORD_REQUIREMENTS_NOT_MET",
              });
            }
          }
          return { context: ctx };
        },
      },
    ],
  },
} satisfies BetterAuthPlugin;

export const auth = betterAuth({
  database: pool,
  secret: process.env.BETTER_AUTH_SECRET,
  session: SESSION_OPTIONS,
  emailAndPassword: {
    enabled: true,
  },
  plugins: [
    username(),
    admin(),
    passwordValidator,
    passkey({
      ...passkeySite(process.env.BETTER_AUTH_URL),
      rpName: "Personal Assistant Hub",
      authenticatorSelection: {
        residentKey: "required",
        userVerification: "required",
      },
      registration: { afterVerification: nameFromContext },
      authentication: { afterVerification: requireSameUser },
    }),
    replacedSession(),
  ],
  socialProviders: {
    // Add providers here if needed
  },
});
