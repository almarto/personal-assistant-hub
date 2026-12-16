# Session Expiry and Reopening on the Last Page — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Execution is native (the user's standing choice): no subagent per task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep the user logged in while they use the app, send them to login when the session really ends, and reopen the installed app on the last page.

**Architecture:** Server code only reads the session, so the browser's own session check renews both the database row and the cookie. `PageLayout` renders two client components: `SessionGuard` (expired session → login) and `LastPage` (save and restore the page). Their rules live in plain modules that can be tested without a browser.

**Tech Stack:** Next.js 16 App Router, React, next-intl, better-auth 1.7.29, Vitest. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-16-session-expiry-and-resume-design.md` (issue #70)

## Global Constraints

- `pnpm` only; no new packages; strict TypeScript, no `any`. No migration.
- Read the relevant guide in `node_modules/next/dist/docs/01-app/` before using a Next.js API.
- Sessions: `expiresIn` 30 days, `updateAge` 1 day. Resume window: 12 hours.
- Storage keys: `last-page` (`localStorage`), `app-started` (`sessionStorage`).
- A network or server error never signs the user out.
- Saved pages and `callbackUrl` have no locale prefix, because the next-intl router adds it.
- Tests are `.ts` in a Node environment, next to the code.

## Review Focus

1. Logging out fires `visibilitychange` while the page unloads: the page just deleted must not be saved again (Task 4).
2. Right after login, `useSession()` can still hold the old empty value: no bounce back to login (Task 2).
3. Returning to the app with no signal: the session check fails and the user stays where they are (Task 2).
4. Edited or corrupt `last-page` values, such as `//evil.com` or broken JSON: ignored (Task 4).
5. A trip guest with no account returns to the app: they stay on the trip (Task 2).

## Files

| File | Responsibility |
| --- | --- |
| `src/lib/session-options.ts` (new) | Session lifetime |
| `src/lib/session.ts` | Read-only session lookup for all server code |
| `src/lib/session-end.ts` (new) | Is the session gone, go to login, log out |
| `src/lib/fetch-with-session.ts` (new) | `fetch` that goes to login on a 401 |
| `src/lib/last-page.ts` (new) | Rules and storage for the last page |
| `src/systemUI/components/PageLayout/SessionGuard.tsx`, `LastPage.tsx` (new) | Connect those rules to React |

---

### Task 1: Session renewal

**Files:** Create `src/lib/session-options.ts`, `src/lib/session.test.ts`. Modify `src/lib/session.ts`, `src/lib/auth.ts`, and the 15 files listed by `grep -rl "auth.api.getSession" src` other than `session.ts` and tests.

**Produces:** `SESSION_OPTIONS: { expiresIn: number; updateAge: number }` (seconds). `getSession()` keeps its signature.

- [ ] **Step 1: Write the failing test.** Mock `@/lib/auth` with a real `betterAuth` instance using `memoryAdapter` from `better-auth/adapters/memory`, `emailAndPassword` and `session: SESSION_OPTIONS`. Mock `headers()` from `next/headers` to return the cookie from a sign-up. Set the stored session's `expiresAt` to 28 days from now (last renewed 2 days ago).

```ts
it("leaves renewal to the browser", async () => {
  expect((await getSession())?.user.email).toBe(EMAIL);
  expect(storedSession.expiresAt).toEqual(expiresAtBefore);
});
it("sends a 30-day cookie on the browser's check after a server read", async () => {
  await getSession();
  const response = await auth.handler(getSessionRequest);
  expect(response.headers.get("set-cookie")).toContain("Max-Age=2592000");
});
```

- [ ] **Step 2:** `pnpm vitest run src/lib/session.test.ts`. Expected: both fail, once `SESSION_OPTIONS` exists.
- [ ] **Step 3: Implement.** `getSession()` passes `query: { disableRefresh: true }`; its comment explains why. `auth.ts` uses `session: SESSION_OPTIONS`.
- [ ] **Step 4:** Replace every direct `auth.api.getSession(...)` call with `getSession()` and remove unused imports. `grep -rn "auth.api.getSession" src` must list only `session.ts` and tests.
- [ ] **Step 5:** `pnpm test && pnpm tsc --noEmit && pnpm lint`. Expected: all pass.
- [ ] **Step 6:** Commit `fix(auth): renew the session cookie while the app is in use`.

### Task 2: Go to login when the session ends

**Files:** Create `src/lib/session-end.ts`, `src/lib/session-end.test.ts`, `SessionGuard.tsx`. Modify `PageLayout.tsx`, `LogoutButton.tsx`, `src/app/[locale]/trips/[id]/layout.tsx`, `src/app/[locale]/baby/page.tsx`, `src/lib/auth-guards.ts`, `src/lib/auth-guards.test.ts`, `src/app/api/trip-planner/invite/[token]/route.ts`.

**Produces:**

```ts
interface SessionResult { data: unknown; error: { status?: number } | null }
/** True only when the server answered that there is no session. */
export async function isSessionGone(check: () => Promise<SessionResult>): Promise<boolean>;
/** "/es/baby/1", "?a=b" → "/es/auth/signin?callbackUrl=%2Fbaby%2F1%3Fa%3Db" */
export function signInPath(pathname: string, search: string): string;
export function goToSignIn(): void;       // window.location.replace(signInPath(...))
export function isLoggingOut(): boolean;
export async function logOut(signOut: () => Promise<{ error: unknown }>): Promise<void>;
// PageLayout gains: requiresSession?: boolean (default true)
```

- [ ] **Step 1: Write the failing tests.**

```ts
// isSessionGone
{ data: null, error: null } → true          { data: null, error: { status: 401 } } → true
{ data: {}, error: null } → false           { data: null, error: { status: 500 } } → false
check rejects with TypeError("Failed to fetch") → false, and the error is logged
// signInPath
("/es/baby/1", "?a=b") → "/es/auth/signin?callbackUrl=%2Fbaby%2F1%3Fa%3Db"
("/en", "") → "/en/auth/signin?callbackUrl=%2F"
// logOut, with a stubbed window.location
success → isLoggingOut() is true during signOut, then location.assign("/")
error → isLoggingOut() is false again and there is no navigation
// requireTripAccess
no session and no guest cookie → TripAccessDeniedError with reason "signin_required"
no session and a matching guest cookie → { type: "guest", participantId }
```

- [ ] **Step 2:** `pnpm vitest run src/lib/session-end.test.ts src/lib/auth-guards.test.ts`. Expected: the new tests fail, except the guest one.
- [ ] **Step 3: Implement `session-end.ts`.** The logging-out flag is a module variable. Full page loads reset it and the cached session, so nothing else has to.
- [ ] **Step 4: Implement `SessionGuard`** (renders `null`). When `useSession()` is neither pending nor refetching and has no data or error, and `isLoggingOut()` is false, it calls `isSessionGone(() => authClient.getSession())` and then `goToSignIn()`. The second check covers the old value after login.
- [ ] **Step 5: Connect it.** `PageLayout` renders the guard when `requiresSession`; the trip layout passes `false`. `LogoutButton` uses `logOut`. `/baby` redirects to login with `callbackUrl: "/baby"`.
- [ ] **Step 6: Trips.** `requireTripAccess` always denies with `signin_required`; update its comment, and remove `reason` and the `notFound()` branch if nothing else uses them. The guest cookie gets `maxAge: 60 * 60 * 24 * 365`.
- [ ] **Step 7:** `pnpm test && pnpm tsc --noEmit && pnpm lint`. Expected: all pass.
- [ ] **Step 8:** Commit `fix(auth): go to login when the session has expired`.

### Task 3: Requests that get a 401

**Files:** Create `src/lib/fetch-with-session.ts`, `src/lib/fetch-with-session.test.ts`. Modify `inventory/page.tsx`, `inventory/components/ItemModal.tsx`, `inventory/locations/[id]/page.tsx`, `inventory/locations/[id]/useLocationData.ts`, `baby/add/AddBabyForm.tsx`.

**Consumes:** `goToSignIn()` from Task 2.

**Produces:** `fetchWithSession(input: RequestInfo | URL, init?: RequestInit): Promise<Response>`

- [ ] **Step 1: Write the failing tests** with `fetch` and `goToSignIn` mocked: a 401 calls `goToSignIn` once and returns the response; 200, 403 and 500 do not call it; a rejected `fetch` rejects with the same error and does not call it.
- [ ] **Step 2:** `pnpm vitest run src/lib/fetch-with-session.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement it and replace every `fetch(` in the five files. `grep -rnE "[^a-zA-Z.]fetch\(" "src/app/[locale]"` must return nothing.
- [ ] **Step 4:** `pnpm test && pnpm tsc --noEmit && pnpm lint`. Expected: all pass.
- [ ] **Step 5:** Commit `fix(inventory): go to login when a request finds no session`.

### Task 4: Reopen on the last page

**Files:** Create `src/lib/last-page.ts`, `src/lib/last-page.test.ts`, `LastPage.tsx`. Modify `PageLayout.tsx`, `src/lib/session-end.ts`, `src/lib/session-end.test.ts`.

**Consumes:** `isLoggingOut()` from Task 2.

**Produces:**

```ts
export const RESUME_WINDOW_MS = 12 * 60 * 60 * 1000;
interface LaunchState {
  stored: string | null; now: number; currentPath: string;
  isInstalled: boolean; hasStarted: boolean;
}
export function pathToResume(state: LaunchState): string | null;
export function saveLastPage(path: string, now: number): void; // no-op while logging out
export function clearLastPage(): void;
/** Reads storage, marks the app as started, deletes the page it returns. */
export function takePathToResume(currentPath: string, isInstalled: boolean, now: number): string | null;
```

- [ ] **Step 1: Write the failing tests.** Base case: `/finances` saved 1 hour ago, current path `/`, installed, not started → `/finances`. Each of these changes alone gives `null`:

```ts
leftAt exactly 12 h ago          leftAt in the future         hasStarted: true
isInstalled: false               currentPath: "/baby"         stored: null
stored: "{broken"                stored: '{"path":1}'         path "/", "//evil.com" or "https://evil.com"
```

With stubbed storages: `takePathToResume` returns the page once and `null` the second time; `saveLastPage` writes nothing while `isLoggingOut()`; a successful `logOut` removes `last-page`.

- [ ] **Step 2:** `pnpm vitest run src/lib/last-page.test.ts src/lib/session-end.test.ts`. Expected: the new tests fail.
- [ ] **Step 3: Implement `last-page.ts`**, and call `clearLastPage()` from `logOut` before it navigates.
- [ ] **Step 4: Implement `LastPage`** (renders `null`), using `usePathname` and `useRouter` from `@/i18n/routing`. On each path change it first calls `takePathToResume`. With a result, it calls `router.replace`; otherwise it calls `saveLastPage`. It also saves when `document.visibilityState` becomes `hidden`. Installed means `matchMedia("(display-mode: standalone)").matches`. `PageLayout` always renders it.
- [ ] **Step 5:** `pnpm test && pnpm tsc --noEmit && pnpm lint && pnpm build`. Expected: all pass.
- [ ] **Step 6:** Commit `fix(pwa): reopen the installed app on the last page`.

### Task 5: Check it by hand

- [ ] **Browser**, with `pnpm dev`:
  - Delete the session cookie and return to the tab on `/finances`: login opens, and logging in returns to `/finances` without a bounce.
  - Do the same on Inventory and `/baby`.
  - Go offline and return to the tab: still on the page.
  - Log out: home opens, with no `last-page` in storage.
  - Open a trip as a guest and return to the tab: still on the trip.
- [ ] **Phone**, by the user after deploy: open a page, swipe the app away and reopen it → same page. This also confirms that `app-started` is cleared when iOS closes the app.
- [ ] Open the PR with `Closes #70`, and list anything not checked.
