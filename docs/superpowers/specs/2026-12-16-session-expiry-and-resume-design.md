# Session expiry and reopening on the last page (#70)

**Why:** the user has to log in again about every 7 days even while using the app. When the session has expired, some pages look empty instead of asking for login. The installed app also seems to jump to home after a while in the background.

## Causes

- **The cookie is not renewed.** `better-auth` renews a session older than one day. On the server, `auth.api.getSession()` extends it in the database, but the new cookie never reaches the browser. The browser's own `/api/auth/get-session` call then sees a renewed session and sends no cookie. Reproduced with version 1.7.29, along with the fix below.
- **Expired sessions are not handled.** Inventory ignores 401 responses, and `/baby` returns `null` without a session.
- **iOS reopens web apps at `start_url` (`/`)** after closing them to free memory. No code redirects to home after time in the background, so this is the likely cause. To be confirmed on the phone.

## Approaches

- **Fix the renewal, check the session in the browser, remember the last page (picked):** fixes the cause and covers an app that is already open.
- Only make sessions longer: the cookie would still expire on a fixed date, just later.
- Only check in `proxy.ts`: does nothing for a page that is already open, and has to leave out trip guests.

## Decided with the user

- Sessions last 30 days since last use.
- An expired session goes to login by itself, in the browser and the installed app.
- The installed app reopens on the last page if it was used in the last 12 hours. The limit is a constant in the code, with no setting for now.

## Technical design

### 1. Renewal

- `src/lib/auth.ts`: `session.expiresIn` is 30 days. `updateAge` stays at 1 day.
- `src/lib/session.ts`: `getSession()` passes `query: { disableRefresh: true }`, so the server only reads the session.
- The 15 other files that call `auth.api.getSession` directly use this helper instead.
- The admin pages read the users from the database, because `auth.api.listUsers` also renews the session on the server.
- Renewal happens in the browser's `/api/auth/get-session` call, which `useSession()` in `Navigation` already makes when a page opens and when the app returns to the foreground. That response can set the cookie.
- Sessions still valid at deploy are extended on their next use. No migration.

### 2. Automatic sign-out

- A client component, `SessionGuard`, is rendered by `PageLayout` and reads `useSession()`.
- When there is no session and no error, it confirms with a new `authClient.getSession()` call. This avoids acting on an old value just after login. If confirmed, it replaces the page with `/auth/signin?callbackUrl=<current page>`.
- A network or server error is not a missing session, so it never signs the user out.
- **Trip guests** have a `tp_guest_*` cookie and no session. `PageLayout` gets a `requiresSession` prop, `true` by default, and `trips/[id]/layout.tsx` passes `false`. That layout already checks access on the server.
- **Trip members with an expired session** currently get a 404 on `/trips/[id]`. Anyone without a session or a valid guest cookie now goes to login instead, whether or not the trip exists, so the response still does not reveal it. A signed-in user without access gets a 404, because signing in again would only lead back there.
- **The guest cookie** lasts one year instead of until the browser closes. The invite token never expires and is still checked on every visit, so removing the guest from the trip ends access at once. Once the invitation is linked to an account, only that account opens the trip.
- **Logging out by hand** still goes to `/`. `LogoutButton` marks the sign-out as intentional so that neither the guard nor a 401 redirects too. If the browser then restores the old page from memory, it reloads.
- `fetchWithSession`, a small wrapper around `fetch`, sends the user to login on a 401. Inventory and the add-baby form use it.
- `/baby` redirects to login on the server, like the other pages.

### 3. Reopening on the last page

| Stored in | Key | Value | Purpose |
|---|---|---|---|
| `localStorage` | `last-page` | `{ path, leftAt }` | Survives iOS closing the app |
| `sessionStorage` | `app-started` | `"1"` | Missing only on a fresh start |

- A client component, `LastPage`, is also rendered by `PageLayout`. It saves the path when the page changes and when the app is hidden (`visibilitychange`), so `leftAt` is the time of last use.
- It restores only if all of these are true: the app is installed (`display-mode: standalone`), `app-started` is missing, the current page is where the app opens (home, or the trip planner for users with only that app), and `leftAt` is less than `RESUME_WINDOW_MS` (12 hours) ago. It then calls `router.replace(path)`.
- The signed-out home does not use `PageLayout`. It only reopens a trip that the visitor has a guest cookie for, and leaves any other saved page for after signing in.
- The decision is a pure function that receives the stored value and the time, so it can be tested without a browser. Invalid stored data is ignored.
- The saved page is deleted when it is used. If it no longer exists or access was removed, the next start goes to home instead of failing again.
- Logging out deletes it. Being signed out automatically keeps it, so logging in again after a fresh start returns to that page.

```
Open the app ─ still in memory? ─ yes → same screen, our code does nothing
                     │ no
                     ▼
              iOS loads "/" ─ used < 12 h ago? ─ yes → last page
                                     │ no
                                     ▼
                                   home
```

## Builder's calls

- Only the path is saved, without the query string. Filters and the selected month are lost, but one-time parameters, such as a bank's response, are not repeated.
- Home may show briefly before the last page, because `localStorage` can only be read in the browser.
- With a fresh start and an expired session, `/` (except for trip guests) keeps showing its current welcome page with the login button.
- `/api/commute` still accepts its API key. Only its session lookup changes.

## Not included

- Restoring unsaved form text or scroll position.
- Handling a session that expires between the page opening and a server action. The check on opening and returning makes this rare with 30-day sessions.
- Push notifications, Face ID and the visual changes (#71, #72, #73).

## Added in review

- Resetting a password ends all of the user's sessions, since they now last longer.
- `getLocationPath` only returns the user's own inventory locations.

## Testing

- **Unit:** renewal using `better-auth`'s memory adapter (a server read followed by a browser call must return a cookie), the reopening rules, the guard's decision (expired, network error, guest, manual logout) and `fetchWithSession`.
- **By hand in the browser:** delete the session cookie, return to the tab and check the login redirect and the return. Repeat as a trip guest, who must stay on the trip.
- **By hand on the phone:** open a page, swipe the app away and reopen it. This also confirms the cause of the jump to home.

## Tasks

1. Session renewal and 30 days.
2. `SessionGuard`, logout, trip guests and `/baby`.
3. `fetchWithSession` in Inventory and the add-baby form.
4. `LastPage`.
