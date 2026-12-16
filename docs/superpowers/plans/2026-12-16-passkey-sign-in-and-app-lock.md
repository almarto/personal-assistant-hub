# Passkey Sign-in and App Lock Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Execution is native (the user's standing choice): no subagent per task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sign in with Face ID or a fingerprint, and lock the installed mobile app after 5 minutes away or on a fresh start.

**Architecture:** The `better-auth` passkey plugin verifies passkeys on the server. `src/lib/passkeys.ts` is the only file that talks to its client. The lock is a small browser store (`src/lib/app-lock.ts`) that hides the page with an attribute on `<html>`; `PageLayout` renders the lock screen and the prompt on top of it.

**Tech Stack:** Next.js 16 App Router, React 19, next-intl, better-auth 1.7.29, Vitest. New dependency: `@better-auth/passkey` 1.7.29.

**Spec:** `docs/superpowers/specs/2026-12-16-passkey-sign-in-and-app-lock-design.md` (issue #72)

## Global Constraints

- `pnpm` only, exact versions, strict TypeScript, no `any`. No new package other than `@better-auth/passkey`.
- Read the relevant guide in `node_modules/next/dist/docs/01-app/` before using a Next.js API.
- CSS uses only tokens from `src/systemUI/theme.css`, with no raw colours.
- Every text goes in both `messages/en.json` and `messages/es.json`.
- Lock limit: 5 minutes. Passkey domain: `almarto.es`. `userVerification` and `residentKey`: `required`.
- Storage keys: `app-lock`, `passkey-prompt-answered` (`localStorage`); `app-unlocked`, `app-hidden-at` (`sessionStorage`).
- Tests are `.ts` in a Node environment, next to the code. Commits follow Conventional Commits.

## Review Focus

1. A session check sent with the old cookie while unlocking: the user stays signed in (Task 1).
2. Fresh start that reopens the last page, so the layout changes while Face ID is showing: one Face ID prompt, not two (Task 3).
3. A corrupt `app-hidden-at`, or a phone clock moved back: the app locks (Task 3).
4. No connection while unlocking: the app stays locked, shows a message and allows another try (Task 2 maps the error, Task 4 shows it).
5. A user with only the trip planner never sees home: they still get the prompt (Task 6).

## Files

| File | Responsibility |
| --- | --- |
| `src/lib/passkey-site.ts` (new) | Passkey domain and accepted addresses |
| `src/lib/replaced-session.ts` (new) | Server plugin that retires replaced sessions |
| `src/lib/passkeys.ts` (new) | Browser operations: check, add, remove, confirm password |
| `src/lib/device-name.ts` (new) | Suggested passkey name |
| `src/lib/app-lock.ts` (new) | Lock rules, storage and store |
| `src/lib/passkey-prompt.ts` (new) | When to offer passkeys |
| `src/hooks/use-passkey-setup.ts` (new) | Add a passkey, asking for the password when needed |
| `src/systemUI/components/PageLayout/AppLock.tsx`, `PasskeyPrompt.tsx` (new, each with a CSS module) | Lock screen and prompt |
| `src/app/[locale]/(apps)/profile/PasskeysCard.tsx` (new, with a CSS module) | Manage passkeys and the lock |

---

### Task 1: Passkeys on the server

**Files:** Create `src/lib/passkey-site.ts`, `src/lib/replaced-session.ts` and their `.test.ts`. Modify `package.json`, `src/lib/auth.ts`, `src/lib/auth-client.ts`.

**Produces:**
- `passkeySite(baseUrl: string | undefined): { rpID: string; origin: string[] }`
- `replacedSession(): BetterAuthPlugin`, `REPLACED_SESSION_GRACE_MS = 60_000`
- `authClient` with `signIn.passkey`, `passkey.*` and `useListPasskeys`

- [x] **Step 1: Write the failing tests**

```ts
// passkey-site.test.ts
it.each([
  ["https://almarto.es", "almarto.es"],
  ["https://www.almarto.es", "almarto.es"],
  ["https://app.almarto.es/", "almarto.es"],
  ["https://localhost:3000", "localhost"],
  ["https://notalmarto.es", "notalmarto.es"],
  [undefined, "localhost"],
])("ties passkeys on %s to %s", (url, rpID) => {
  expect(passkeySite(url).rpID).toBe(rpID);
});
it("accepts the configured address and both main ones", () => {
  expect(passkeySite("https://app.almarto.es/").origin).toEqual([
    "https://app.almarto.es", "https://almarto.es", "https://www.almarto.es",
  ]);
  expect(passkeySite("https://localhost:3000").origin).toEqual(["https://localhost:3000"]);
});
```

`replaced-session.test.ts` uses a real `betterAuth` with `memoryAdapter`, as `session.test.ts` does, plus `username()` and `replacedSession()`. Sign up, then sign in at `/api/auth/sign-in/username` through `auth.handler`, sending the first session's cookie:

```ts
it("expires the replaced session within a minute", ...)   // first session: expiresAt <= now + 60_000
it("keeps the old cookie working during that minute", ...) // get-session with the old cookie returns the user
it("leaves sessions of other devices alone", ...)          // signing in without a cookie changes no other expiresAt
it("deletes the user's expired sessions", ...)             // a row with a past expiresAt is gone after signing in
```

- [x] **Step 2: Run** `pnpm vitest run src/lib/passkey-site.test.ts src/lib/replaced-session.test.ts`. Expected: FAIL, modules not found.

- [x] **Step 3: Implement both modules.** `replacedSession` is an `after` hook for the paths `/sign-in/username` and `/passkey/verify-authentication` only, because admin impersonation must keep the original session. It compares `ctx.context.newSession` with the token in the request's signed session cookie and does nothing if they match. Use `internalAdapter.updateSession` for the replaced one and `adapter.deleteMany` (`expiresAt` `lt` now, same `userId`) for expired ones.

- [x] **Step 4: Run the same tests.** Expected: PASS.

- [x] **Step 5: Install and connect the plugin.** `pnpm add --save-exact @better-auth/passkey@1.7.29`. In `auth.ts`:

```ts
passkey({
  ...passkeySite(process.env.BETTER_AUTH_URL),
  rpName: "Personal Assistant Hub",
  authenticatorSelection: { residentKey: "required", userVerification: "required" },
}),
replacedSession(),
```

Add `passkeyClient()` from `@better-auth/passkey/client` to `auth-client.ts`.

- [x] **Step 6: Create the table locally and verify.** Run `pnpm migrate`, then `pnpm tsc --noEmit && pnpm lint && pnpm test`. Expected: the migration creates `passkey`, everything passes, and `git diff package.json` shows one new line with no `^`.

- [x] **Step 7: Commit** `feat(auth): verify passkeys on the server`.

---

### Task 2: Sign in with a passkey

**Files:** Create `src/lib/passkeys.ts`, `src/lib/passkeys.test.ts`. Modify `src/app/[locale]/auth/signin/SignInForm.tsx`, `src/app/[locale]/auth/auth.module.css`, `messages/*.json`.

**Consumes:** `authClient` from Task 1.

**Produces:**

```ts
export type PasskeyStatus =
  | "ok" | "cancelled" | "password-required" | "unknown-passkey"
  | "already-added" | "wrong-password" | "failed";
export function passkeyStatus(error: { code?: string } | null): PasskeyStatus;
export function arePasskeysSupported(): boolean;               // window.PublicKeyCredential
export async function checkPasskey(): Promise<PasskeyStatus>;  // signs in, or unlocks
export async function addPasskey(name: string): Promise<PasskeyStatus>;
export async function removePasskey(id: string): Promise<PasskeyStatus>;
export async function confirmPassword(username: string, password: string): Promise<PasskeyStatus>;
```

- [x] **Step 1: Write the failing test**, mocking `@/lib/auth-client`.

```ts
it.each([
  [null, "ok"],
  ["AUTH_CANCELLED", "cancelled"],
  ["ERROR_CEREMONY_ABORTED", "cancelled"],
  ["ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY", "cancelled"],
  ["SESSION_NOT_FRESH", "password-required"],
  ["PASSKEY_NOT_FOUND", "unknown-passkey"],
  ["ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED", "already-added"],
  ["INVALID_USERNAME_OR_PASSWORD", "wrong-password"],
  ["SOMETHING_ELSE", "failed"],
])("maps %s to %s", (code, status) => {
  expect(passkeyStatus(code ? { code } : null)).toBe(status);
});
it("reports a lost connection as failed", async () => {
  vi.mocked(authClient.signIn.passkey).mockRejectedValue(new TypeError("Failed to fetch"));
  expect(await checkPasskey()).toBe("failed");
});
```

- [x] **Step 2: Run** `pnpm vitest run src/lib/passkeys.test.ts`. Expected: FAIL, module not found.

- [x] **Step 3: Implement.** Each operation wraps one `authClient` call, logs unexpected errors with `console.error` and returns a status. None of them throws.

- [x] **Step 4: Run the test.** Expected: PASS.

- [x] **Step 5: Add the login button** below the password form, after an "or" separator, with the `Button` `outline` variant and lucide's `ScanFace` icon. Show it only when `arePasskeysSupported()`, read with `useSyncExternalStore` and a `false` server value so hydration matches. Move the existing `onSuccess` navigation to a function that both logins call. `cancelled` shows nothing; the other statuses show their message.

| Key in `Passkeys` | en | es |
| --- | --- | --- |
| `signIn` | Face ID or fingerprint | Face ID o huella |
| `or` | or | o |
| `unknownPasskey` | This passkey was removed from your account. Use your password. | Esta llave de acceso ya no está en tu cuenta. Usa tu contraseña. |
| `alreadyAdded` | This device already has a passkey for your account. | Este dispositivo ya tiene una llave de acceso para tu cuenta. |
| `wrongPassword` | Wrong password. | Contraseña incorrecta. |
| `failed` | It didn't work. Check your connection and try again. | No ha funcionado. Comprueba tu conexión e inténtalo de nuevo. |

- [x] **Step 6: Run** `pnpm tsc --noEmit && pnpm lint && pnpm test`. Expected: all pass.

- [x] **Step 7: Commit** `feat(auth): sign in with Face ID or fingerprint`.

---

### Task 3: Lock rules

**Files:** Create `src/lib/app-lock.ts`, `src/lib/app-lock.test.ts`. Modify `src/lib/last-page.ts` (export `LAUNCH_PATHS`), `SignInForm.tsx`.

**Consumes:** `isInstalledApp()` from `src/lib/last-page.ts`; `PasskeyStatus` from Task 2.

**Produces:**

```ts
export const APP_LOCK_AFTER_MS = 5 * 60 * 1000;
export interface LockState {
  isEnabled: boolean; isPhoneApp: boolean; isUnlocked: boolean;
  hiddenAt: string | null; now: number;
}
export function shouldLock(state: LockState): boolean;
export function isPhoneApp(): boolean;              // isInstalledApp() and (pointer: coarse)
export function isAppLockEnabled(): boolean;
export function enableAppLock(): void;              // also unlocks and answers the prompt
export function disableAppLock(): void;             // also answers the prompt
export function isPromptAnswered(): boolean;
export function markPromptAnswered(): void;
export function unlockApp(): void;
export function onAppHidden(now: number): void;
export function onAppShown(now: number): void;
export function isAppLocked(): boolean;
export function subscribeToAppLock(listener: () => void): () => void;
/** Runs `check` at most once per lock; later calls get the same promise. */
export function unlockAutomatically(check: () => Promise<PasskeyStatus>): Promise<PasskeyStatus>;
export const HIDE_BEFORE_PAINT_SCRIPT: string;
```

- [x] **Step 1: Write the failing tests**, stubbing `localStorage`, `sessionStorage`, `window.matchMedia` and `document.documentElement` with `vi.stubGlobal`. Reset modules between tests.

```ts
const unlocked = { isEnabled: true, isPhoneApp: true, isUnlocked: true, hiddenAt: null, now: NOW };
it.each([
  ["in use", {}, false],
  ["on a fresh start", { isUnlocked: false }, true],
  ["just under 5 minutes away", { hiddenAt: String(NOW - APP_LOCK_AFTER_MS + 1) }, false],
  ["5 minutes away", { hiddenAt: String(NOW - APP_LOCK_AFTER_MS) }, true],
  ["with a corrupt time", { hiddenAt: "abc" }, true],
  ["with a time in the future", { hiddenAt: String(NOW + 1) }, true],
  ["when turned off", { isEnabled: false, isUnlocked: false }, false],
  ["in a browser", { isPhoneApp: false, isUnlocked: false }, false],
])("%s", (_, change, locked) => {
  expect(shouldLock({ ...unlocked, ...change })).toBe(locked);
});
it("hides the page as soon as the app is hidden, and shows it after a quick switch", ...)
it("does not hide the page when the lock is off", ...)
it("stays locked after a reload until it is unlocked", ...)  // onAppShown locks -> new module instance -> still locked
it("asks once when the layout changes during Face ID", ...)  // two unlockAutomatically calls -> check called once
it("asks again the next time it locks", ...)
it("stays locked when the check fails", ...)                 // check resolves "failed" -> isAppLocked() is true
```

- [x] **Step 2: Run** `pnpm vitest run src/lib/app-lock.test.ts`. Expected: FAIL, module not found.

- [x] **Step 3: Implement.**
  - The page is hidden by `data-app-locked` on `<html>`, set synchronously rather than through React, so it applies before iOS pictures the app.
  - `onAppHidden` saves `app-hidden-at` and sets the attribute, only if the lock is on and this is the phone app. If already locked it changes nothing.
  - `onAppShown` applies `shouldLock` and clears `app-hidden-at`. When locking, it removes `app-unlocked` and leaves the attribute; otherwise it removes the attribute.
  - `unlockAutomatically` unlocks when `check` returns `ok`.
  - `HIDE_BEFORE_PAINT_SCRIPT` sets the attribute when the lock is on, this is the phone app, and either `app-unlocked` is missing or `app-hidden-at` exists. It does not repeat the 5-minute rule: `onAppShown` decides once React runs.

- [x] **Step 4: Run the test.** Expected: PASS.

- [x] **Step 5: Call `unlockApp()` in the shared success function of `SignInForm`**, so signing in does not lead to a lock screen.

- [x] **Step 6: Run** `pnpm tsc --noEmit && pnpm lint && pnpm test`, then **commit** `feat(auth): decide when the installed app locks`.

---

### Task 4: Lock screen

**Files:** Create `AppLock.tsx`, `AppLock.module.css` in `src/systemUI/components/PageLayout/`. Modify `PageLayout.tsx`, `PageLayout.test.ts`, `src/app/[locale]/layout.tsx`, `src/app/globals.css`, `src/app/[locale]/trips/[id]/layout.tsx` and its test, `messages/*.json`.

**Consumes:** the store from Task 3; `checkPasskey`, `confirmPassword` from Task 2; `logOut` from `src/lib/session-end.ts`.

**Produces:** `PageLayout` prop `hasAccount?: boolean`, which defaults to `requiresSession`.

- [x] **Step 1: Write the failing tests.** Mock `./AppLock` in `PageLayout.test.ts` to render `<i data-lock />`.

```ts
it("can lock pages that need a session", ...)         // default props -> contains data-lock
it("never locks a trip guest", ...)                   // requiresSession: false -> no data-lock
it("locks a trip opened with an account", ...)        // requiresSession: false, hasAccount: true -> data-lock
```

In the trip layout test: `requireTripAccess` returning `type: "guest"` gives `hasAccount: false`, and `"participant"` gives `true`.

- [x] **Step 2: Run** `pnpm vitest run src/systemUI/components/PageLayout "src/app/[locale]/trips"`. Expected: the new tests FAIL.

- [x] **Step 3: Build `AppLock`** and render it first in `PageLayout` when `hasAccount`.
  - It renders `HIDE_BEFORE_PAINT_SCRIPT` with the `InlineScript` pattern from `02-guides/preventing-flash-before-hydration.md`. Add `suppressHydrationWarning` to `<html>`.
  - In `globals.css`, `html[data-app-locked] body { visibility: hidden; }`. The lock dialog sets `visibility: visible`.
  - An effect calls `onAppShown(Date.now())` on mount and listens to `visibilitychange`.
  - When locked (`useSyncExternalStore`), it shows a full-screen modal `<dialog>` with an opaque background and safe-area padding. `cancel` is prevented. On opening it calls `unlockAutomatically(checkPasskey)`.
  - "Unlock" stays enabled during the automatic try, because that call may never finish. It calls `checkPasskey` directly and then `unlockApp()` on `ok`.
  - "Use password" shows one password field and calls `confirmPassword` with the username from `authClient.useSession()`.
  - "Log out" calls `logOut(() => authClient.signOut())`.
  - `cancelled` shows nothing. Other statuses show the `Passkeys` message in a `role="alert"`.

| Key in `AppLock` | en | es |
| --- | --- | --- |
| `title` | App locked | App bloqueada |
| `unlock` | Unlock | Desbloquear |
| `usePassword` | Use password | Usar contraseña |

Reuse `Auth.password` and `Auth.logout` for the rest.

- [x] **Step 4: Run** `pnpm tsc --noEmit && pnpm lint && pnpm test`. Expected: all pass.

- [x] **Step 5: Commit** `feat(auth): lock the installed app with Face ID`.

---

### Task 5: Manage passkeys in the profile

**Files:** Create `src/lib/device-name.ts` and its test, `src/hooks/use-passkey-setup.ts`, `PasskeysCard.tsx`, `PasskeysCard.module.css`. Modify `src/app/[locale]/(apps)/profile/page.tsx`, `messages/*.json`.

**Consumes:** Task 2 operations; `isPhoneApp`, `isAppLockEnabled`, `enableAppLock`, `disableAppLock` from Task 3; `useDangerConfirm`.

**Produces:**
- `deviceName(userAgent: string, maxTouchPoints: number): string`
- `usePasskeySetup(username: string): { status: PasskeyStatus | null; isBusy: boolean; needsPassword: boolean; add(name: string): Promise<boolean>; submitPassword(password: string): Promise<boolean> }`. `submitPassword` confirms the password and then repeats the last `add`. Both return whether the passkey was added.

- [x] **Step 1: Write the failing test** for `deviceName` with real user agent strings: iPhone → `iPhone`; Macintosh with 5 touch points → `iPad`; Macintosh with 0 → `Mac`; Android → `Android`; Windows → `Windows`; anything else → `Passkey`.

- [x] **Step 2: Run** `pnpm vitest run src/lib/device-name.test.ts`. Expected: FAIL. **Implement** it and run again. Expected: PASS.

- [x] **Step 3: Build the hook and `PasskeysCard`**, and render the card under `ProfileClient`.
  - The list comes from `authClient.useListPasskeys()`. If it fails, the card shows `listFailed` and the rest of the profile keeps working.
  - Adding shows a name field filled with `deviceName(...)`, and a password field if `needsPassword`.
  - Removing uses `useDangerConfirm` with the title and description below.
  - The "Lock this app" switch (`role="switch"`) shows only when `isPhoneApp()`. It is disabled without passkeys, with `lockNeedsPasskey` as help text. Turning it on calls `checkPasskey()` and then `enableAppLock()` on `ok`; if cancelled it stays off and shows `lockCheckFailed`. Turning it off calls `disableAppLock()`.
  - Dates use next-intl's `useFormatter`.

| Key in `Passkeys` | en | es |
| --- | --- | --- |
| `title` | Face ID and fingerprint | Face ID y huella |
| `empty` | You have no passkeys yet. | Aún no tienes llaves de acceso. |
| `add` | Add passkey | Añadir llave de acceso |
| `name` | Name | Nombre |
| `passwordNeeded` | Enter your password to continue. | Introduce tu contraseña para continuar. |
| `continue` | Continue | Continuar |
| `remove` | Remove {name} | Eliminar {name} |
| `removeTitle` | Remove this passkey? | ¿Eliminar esta llave de acceso? |
| `removeDescription` | You won't be able to sign in with it. Delete it from your device's password manager too. | No podrás iniciar sesión con ella. Elimínala también del gestor de contraseñas de tu dispositivo. |
| `listFailed` | Your passkeys couldn't be loaded. | No se han podido cargar tus llaves de acceso. |
| `lock` | Lock this app | Bloquear esta app |
| `lockHelp` | Asks for Face ID when you open it or after 5 minutes away. | Pide Face ID al abrirla o tras 5 minutos fuera. |
| `lockNeedsPasskey` | Add a passkey first. | Añade antes una llave de acceso. |
| `lockCheckFailed` | Face ID wasn't confirmed. If this phone has no passkey, add one first. | No se ha confirmado Face ID. Si este móvil no tiene llave de acceso, añádela antes. |

- [x] **Step 4: Run** `pnpm tsc --noEmit && pnpm lint && pnpm test`. Expected: all pass.

- [x] **Step 5: Commit** `feat(profile): manage passkeys and the app lock`.

---

### Task 6: Offer to turn it on

**Files:** Create `src/lib/passkey-prompt.ts` and its test, `PasskeyPrompt.tsx`, `PasskeyPrompt.module.css`. Modify `PageLayout.tsx`, `PageLayout.test.ts`, `messages/*.json`.

**Consumes:** `LAUNCH_PATHS`, the Task 3 store, `usePasskeySetup` and `deviceName` from Task 5, `checkPasskey`.

**Produces:**

```ts
export interface PromptState {
  path: string; isSupported: boolean; isAnswered: boolean;
  isPhoneApp: boolean; isLockEnabled: boolean;
  /** Null while loading or if the list could not be read. */
  passkeyCount: number | null;
}
export function shouldOfferPasskeys(state: PromptState): boolean;
```

- [x] **Step 1: Write the failing test**

```ts
const browser = { path: "/", isSupported: true, isAnswered: false, isPhoneApp: false, isLockEnabled: false, passkeyCount: 0 };
it.each([
  ["a browser without passkeys", {}, true],
  ["a browser when a passkey exists", { passkeyCount: 1 }, false],
  ["the phone app with the lock off", { isPhoneApp: true, passkeyCount: 1 }, true],
  ["the phone app with the lock on", { isPhoneApp: true, isLockEnabled: true }, false],
  ["the trip planner, where some users start", { path: "/trip-planner" }, true],
  ["any other page", { path: "/finances" }, false],
  ["after answering", { isAnswered: true }, false],
  ["without passkey support", { isSupported: false }, false],
  ["before the list loads", { passkeyCount: null }, false],
])("%s", (_, change, offered) => {
  expect(shouldOfferPasskeys({ ...browser, ...change })).toBe(offered);
});
```

Add to `PageLayout.test.ts`: a trip guest never gets the prompt.

- [x] **Step 2: Run** `pnpm vitest run src/lib/passkey-prompt.test.ts`. Expected: FAIL. **Implement** it and run again. Expected: PASS.

- [x] **Step 3: Build `PasskeyPrompt`**, rendered by `PageLayout` when `hasAccount`.
  - Mount the part that calls `useListPasskeys()` only when the prompt is unanswered and on a launch path, so other pages make no extra request.
  - A modal `<dialog>`. Escape counts as "Not now", which calls `markPromptAnswered()`.
  - "Turn on" with no passkeys calls `add(deviceName(...))`; on a phone with passkeys it calls `checkPasskey()`. On success: `enableAppLock()` if the lock switch is on, otherwise `markPromptAnswered()`, and it closes.
  - If that check is cancelled, stay open and also show an `addHere` button that calls `add(...)`, for a phone that does not have the synced passkey.
  - Show the password field when `needsPassword`.

| Key in `PasskeyPrompt` | en | es |
| --- | --- | --- |
| `title` | Use Face ID or fingerprint? | ¿Usar Face ID o huella? |
| `description` | Sign in without your password. | Inicia sesión sin contraseña. |
| `lock` | Lock the app when I leave | Bloquear la app al salir |
| `turnOn` | Turn on | Activar |
| `notNow` | Not now | Ahora no |
| `addHere` | Add a passkey on this phone | Añadir una llave de acceso en este móvil |

- [x] **Step 4: Run** `pnpm tsc --noEmit && pnpm lint && pnpm test`, then **commit** `feat(auth): offer passkeys and the app lock on the home page`.

---

### Task 7: Check the whole flow

- [x] **Step 1: Build.** `pnpm build`. Expected: success.
- [x] **Step 2: In Chrome at `https://localhost:3000`** with a CDP virtual authenticator (internal transport, resident key, user verification): accept the prompt, log out, sign in with the button, return to a `callbackUrl`, then remove the passkey and see the `unknownPasskey` message.
- [x] **Step 3: Lock, emulating the installed app.** Override `matchMedia` for `(display-mode: standalone)` and `(pointer: coarse)` before the page loads. Check: a reload with `app-unlocked` removed shows no content before the lock; an `app-hidden-at` of 5 minutes ago locks; the password unlocks; Escape does not close it; offline shows `failed` and stays locked; an open danger confirmation is covered.
- [x] **Step 4: Open a trip as a guest.** No lock and no prompt.
- [x] **Step 5: Update the README** if it lists auth features, and tick this plan's boxes. Commit `docs(auth): record passkey checks`.
- [x] **Step 6: Hand the user the iPhone checklist** from the spec's Testing section, to run after the production deploy, and the `BETTER_AUTH_URL` check to do before merging.
