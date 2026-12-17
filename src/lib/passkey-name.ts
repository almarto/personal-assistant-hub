import type { PasskeyOptions } from "@better-auth/passkey";

type AfterRegistration = NonNullable<
  NonNullable<PasskeyOptions["registration"]>["afterVerification"]
>;

/**
 * Names the passkey in the profile, such as "iPhone". It arrives as `context`
 * because the plugin would also show a `name` as the account in the device's
 * passkey picker, where people who share a phone couldn't tell theirs apart.
 */
export const nameFromContext: AfterRegistration = async ({ context }) => ({
  name: context ?? undefined,
});
