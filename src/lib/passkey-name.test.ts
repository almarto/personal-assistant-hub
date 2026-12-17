import { createHash, generateKeyPairSync } from "node:crypto";

import { passkey } from "@better-auth/passkey";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { expect, it } from "vitest";

import { nameFromContext } from "./passkey-name";
import { passkeySite } from "./passkey-site";

const ORIGIN = "https://localhost:3000";

const database: Record<string, Record<string, unknown>[]> = {
  user: [],
  session: [],
  account: [],
  verification: [],
  passkey: [],
};

const auth = betterAuth({
  baseURL: ORIGIN,
  secret: "a-secret-used-only-in-these-tests",
  database: memoryAdapter(database),
  emailAndPassword: { enabled: true },
  plugins: [
    passkey({
      ...passkeySite(ORIGIN),
      registration: { afterVerification: nameFromContext },
    }),
  ],
});

function cookiesOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
}

/** A new passkey as authenticators send it: CBOR, without attestation. */
function attestationObject(credentialID: Buffer): Buffer {
  const { publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const { x = "", y = "" } = publicKey.export({ format: "jwk" });
  const presentVerifiedAndAttested = 0x45;
  const authenticatorData = Buffer.concat([
    createHash("sha256").update("localhost").digest(),
    Buffer.from([presentVerifiedAndAttested, 0, 0, 0, 0]),
    Buffer.alloc(16),
    Buffer.from([0, credentialID.length]),
    credentialID,
    Buffer.from("a5010203262001215820", "hex"),
    Buffer.from(x, "base64url"),
    Buffer.from("225820", "hex"),
    Buffer.from(y, "base64url"),
  ]);
  return Buffer.concat([
    Buffer.from([0xa3, 0x63]),
    Buffer.from("fmt"),
    Buffer.from([0x64]),
    Buffer.from("none"),
    Buffer.from([0x67]),
    Buffer.from("attStmt"),
    Buffer.from([0xa0, 0x68]),
    Buffer.from("authData"),
    Buffer.from([0x58, authenticatorData.length]),
    authenticatorData,
  ]);
}

it("shows the user in the device's picker and the name in the profile", async () => {
  const signUp = await auth.api.signUpEmail({
    body: {
      email: "user@example.com",
      password: "a-Passw0rd!",
      name: "User",
    },
    asResponse: true,
  });
  const cookie = cookiesOf(signUp);

  const options = await auth.handler(
    new Request(
      `${ORIGIN}/api/auth/passkey/generate-register-options?context=iPhone`,
      { headers: { cookie } }
    )
  );
  const { challenge, user } = await options.json();
  expect(user.name).toBe("user@example.com");

  const credentialID = Buffer.from("a-new-passkey");
  const id = credentialID.toString("base64url");
  const clientData = JSON.stringify({
    type: "webauthn.create",
    challenge,
    origin: ORIGIN,
  });
  const response = await auth.handler(
    new Request(`${ORIGIN}/api/auth/passkey/verify-registration`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: ORIGIN,
        cookie: `${cookie}; ${cookiesOf(options)}`,
      },
      body: JSON.stringify({
        response: {
          id,
          rawId: id,
          type: "public-key",
          clientExtensionResults: {},
          response: {
            clientDataJSON: Buffer.from(clientData).toString("base64url"),
            attestationObject:
              attestationObject(credentialID).toString("base64url"),
          },
        },
      }),
    })
  );
  expect(response.status).toBe(200);
  expect(database.passkey).toMatchObject([
    { name: "iPhone", userId: database.user[0].id },
  ]);
});
