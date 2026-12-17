import { createHash, generateKeyPairSync, type KeyObject, sign } from "node:crypto";

import { passkey } from "@better-auth/passkey";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { beforeEach, describe, expect, it } from "vitest";

import { requireSameUser } from "./passkey-owner";
import { passkeySite } from "./passkey-site";

const ORIGIN = "https://localhost:3000";
const PASSWORD = "a-Passw0rd!";

interface Row {
  [field: string]: unknown;
}

const database: Record<string, Row[]> = {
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
      authentication: { afterVerification: requireSameUser },
    }),
  ],
});

function cookiesOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
}

interface Account {
  cookie: string;
  credentialID: string;
  privateKey: KeyObject;
}

/** The public key as authenticators send it (COSE, ES256). */
function coseKey(publicKey: KeyObject): Buffer {
  const { x = "", y = "" } = publicKey.export({ format: "jwk" });
  return Buffer.concat([
    Buffer.from("a5010203262001215820", "hex"),
    Buffer.from(x, "base64url"),
    Buffer.from("225820", "hex"),
    Buffer.from(y, "base64url"),
  ]);
}

async function createAccount(name: string): Promise<Account> {
  const response = await auth.api.signUpEmail({
    body: { email: `${name}@example.com`, password: PASSWORD, name },
    asResponse: true,
  });
  const { privateKey, publicKey } = generateKeyPairSync("ec", {
    namedCurve: "P-256",
  });
  const credentialID = Buffer.from(`passkey-of-${name}`).toString("base64url");
  database.passkey.push({
    id: name,
    userId: database.user[database.user.length - 1].id,
    credentialID,
    publicKey: coseKey(publicKey).toString("base64"),
    counter: 0,
    deviceType: "multiDevice",
    backedUp: true,
  });
  return { cookie: cookiesOf(response), credentialID, privateKey };
}

/** What the browser does: get a challenge, sign it and send it back. */
async function usePasskey(account: Account, cookie: string): Promise<Response> {
  const options = await auth.handler(
    new Request(`${ORIGIN}/api/auth/passkey/generate-authenticate-options`, {
      headers: { cookie },
    })
  );
  const { challenge } = await options.json();
  const clientData = Buffer.from(
    JSON.stringify({ type: "webauthn.get", challenge, origin: ORIGIN })
  );
  const sha256 = (data: string | Buffer) =>
    createHash("sha256").update(data).digest();
  const userPresentAndVerified = 0x05;
  const authenticatorData = Buffer.concat([
    sha256("localhost"),
    Buffer.from([userPresentAndVerified, 0, 0, 0, 0]),
  ]);
  const signature = sign(
    "sha256",
    Buffer.concat([authenticatorData, sha256(clientData)]),
    account.privateKey
  );

  return auth.handler(
    new Request(`${ORIGIN}/api/auth/passkey/verify-authentication`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: ORIGIN,
        cookie: [cookie, cookiesOf(options)].filter(Boolean).join("; "),
      },
      body: JSON.stringify({
        response: {
          id: account.credentialID,
          rawId: account.credentialID,
          type: "public-key",
          response: {
            clientDataJSON: clientData.toString("base64url"),
            authenticatorData: authenticatorData.toString("base64url"),
            signature: signature.toString("base64url"),
          },
        },
      }),
    })
  );
}

describe("requireSameUser", () => {
  let owner: Account;
  let other: Account;

  beforeEach(async () => {
    Object.values(database).forEach((rows) => (rows.length = 0));
    owner = await createAccount("owner");
    other = await createAccount("other");
  });

  it("signs in without a session", async () => {
    const response = await usePasskey(owner, "");
    expect(response.status).toBe(200);
    expect((await response.json()).user.name).toBe("owner");
  });

  it("unlocks with the signed-in user's passkey", async () => {
    expect((await usePasskey(owner, owner.cookie)).status).toBe(200);
  });

  it("does not unlock with someone else's passkey", async () => {
    const sessionCount = database.session.length;
    const response = await usePasskey(other, owner.cookie);
    expect(response.status).toBe(401);
    expect((await response.json()).code).toBe("PASSKEY_NOT_FOUND");
    expect(database.session).toHaveLength(sessionCount);
  });
});
