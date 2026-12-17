import type { PasskeyOptions } from "@better-auth/passkey";
import { APIError, getSessionFromCtx } from "better-auth/api";

type AfterVerification = NonNullable<
  NonNullable<PasskeyOptions["authentication"]>["afterVerification"]
>;

interface StoredPasskey {
  userId: string;
}

/**
 * While signed in, a passkey unlocks the app, so it must belong to that user.
 * Otherwise, on a shared phone, anyone's passkey would reveal the open page.
 */
export const requireSameUser: AfterVerification = async ({
  ctx,
  clientData,
}) => {
  const session = await getSessionFromCtx(ctx);
  if (!session) return;

  const passkey = await ctx.context.adapter.findOne<StoredPasskey>({
    model: "passkey",
    where: [{ field: "credentialID", value: clientData.id }],
  });
  if (passkey?.userId === session.user.id) return;
  throw new APIError("UNAUTHORIZED", {
    code: "PASSKEY_NOT_FOUND",
    message: "The passkey belongs to another user",
  });
};
