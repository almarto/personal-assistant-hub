# Passkey sign-in and app lock (#72)

**Why:** sign in with Face ID or a fingerprint instead of typing the password, and stop anyone who picks up the unlocked phone from opening the app.

## Decided with the user

- Passkeys work on the phone and in the computer's browser (Touch ID). One passkey, synced between devices, should be enough.
- The login page offers Face ID or fingerprint, including after logging out. The password stays as a fallback.
- The installed mobile app locks after 5 minutes away and on every fresh start.
- The app offers to turn this on by itself, like many apps do, instead of waiting for the user to find it in the profile.
- The lock is a screen over the app: it protects the screen, not the server.
- Everything goes in one PR.

## Approaches for the lock

- **Lock screen over the app (picked):** returns to the same screen and keeps unsaved forms. The session stays valid underneath, so it stops someone holding the phone, not someone able to extract the session from it.
- Log out after 5 minutes away: reuses the login page but loses unsaved work, and can only run when the app is reopened.
- Enforce the lock on the server: the strongest, but every page, action and API route has to respect it.

For passkeys, the only candidate was the `@better-auth/passkey` plugin. Verifying WebAuthn signatures is not something to write in-house.

## What the user sees

```
Login page                    Lock screen                 Profile
┌───────────────────────┐    ┌───────────────────────┐   ┌──────────────────────────┐
│ Username              │    │          🔒           │   │ Face ID and fingerprint  │
│ Password              │    │   App locked          │   │  iPhone · 16 Dec 2026 🗑 │
│ [ Sign in ]           │    │ [ Unlock ]            │   │ [ Add passkey ]          │
│ ───────── or ──────── │    │ Use password          │   │                          │
│ [ Face ID or          │    │ Log out               │   │ Lock this app      [ ● ] │
│   fingerprint ]       │    └───────────────────────┘   └──────────────────────────┘
└───────────────────────┘
```

### Login page

- The button shows only if the browser supports passkeys. It waits for a tap and never prompts by itself.
- After signing in, it follows `callbackUrl` with the same checks as the password login.
- Cancelling the prompt is not an error. An unknown passkey (removed from the profile) shows a message suggesting the password.

### Prompt to turn it on

```
┌─────────────────────────────────┐
│  Use Face ID or fingerprint?    │
│  Sign in without your password. │
│                                 │
│  Lock the app when I leave [●]  │  <- installed mobile app only
│                                 │
│  [ Turn on ]      Not now       │
└─────────────────────────────────┘
```

- It appears on the home page (or the trip planner, for users who only have that app) for a signed-in user, right after logging in or when already signed in. Sessions last 30 days, so waiting for the next login could take weeks. Staying on the home page avoids interrupting a task.
- **In the installed mobile app** it appears if the lock is off on that phone. "Turn on" adds a passkey, or checks the existing one, and turns on the lock unless its switch was turned off.
- **In a browser** it appears only if passkeys are supported and the user has none yet. It does not mention the lock.
- It uses the suggested passkey name, and asks for the password first if the login is more than a day old.
- It is answered once per device: after "Turn on" succeeds or "Not now", it does not come back. Cancelling Face ID keeps it open to try again. The profile can always change the choice.
- It never shows to trip guests or over the lock screen.

### Profile

- A new card below the user form lists the passkeys with name and date, and adds or removes them.
- Adding asks for a name, with a suggestion based on the device. If the login is more than a day old, it asks for the password first: `better-auth` requires a recent login, and that check stays on.
- Removing uses the shared danger confirmation. It explains that the passkey also has to be deleted from the device's password manager.
- "Lock this app" shows only in the installed app on a touch device. Turning it on requires a successful Face ID check on that phone, so it needs a passkey first. The setting belongs to that phone.

### Lock

- **Locks** when the app was hidden for 5 minutes or more, or has just been started. The limit is a constant in the code.
- **Face ID starts by itself** when the lock appears. If iOS refuses or the user cancels, the Unlock button stays available.
- **"Use password"** asks only for the password, since the user is known.
- **"Log out"** is the way out for a forgotten password, which is reset from the login page.
- Signing in counts as unlocking. Logging out keeps the setting for the next login.
- If the session has expired, the login page shows instead of the lock.
- Trip guests have no account and are never locked. The same trip page does lock for a signed-in user.

## Technical design

### 1. Passkeys

- Add `@better-auth/passkey` `1.7.29`, the same version as `better-auth`. It brings in `@simplewebauthn/server` and `@simplewebauthn/browser`.
- **Domain:** passkeys belong to `almarto.es`, not `www.almarto.es`, so they survive a move to another subdomain. A pure function derives it from `BETTER_AUTH_URL`: `almarto.es` for that domain and its subdomains, otherwise the URL's own host (`localhost` in development). On that domain the server accepts passkeys from `BETTER_AUTH_URL`, `https://almarto.es` and `https://www.almarto.es`.
- `userVerification` and `residentKey` are `required`: a passkey always asks for biometrics or the device passcode, and works without typing a username.
- **Database:** the `better-auth` migration creates the `passkey` table. It already runs before our SQL files on production deploys, so no new SQL file is needed.
- **Sessions:** every passkey or password check creates a new session. A hook makes the one it replaces expire a minute later and deletes the user's expired ones, otherwise several unlocks a day would pile up for 30 days. It is not deleted at once because a session check already on its way with the old cookie would clear the new one and log the user out.

### 2. Lock

| Stored in | Key | Purpose |
|---|---|---|
| `localStorage` | `app-lock` | The lock is on for this phone |
| `localStorage` | `passkey-prompt-answered` | The prompt was already answered on this device |
| `sessionStorage` | `app-unlocked` | Missing on a fresh start or while locked |
| `sessionStorage` | `app-hidden-at` | When the app was last hidden |

- The decision is a pure function of those values, the time, and whether the app is installed.
- `AppLock`, a client component, is rendered by `PageLayout`. `trips/[id]/layout.tsx` tells it whether the visitor has an account.
- It is a modal `<dialog>`, which covers other open dialogs and makes the page behind it unreachable. Escape does not close it.
- **No flash on a fresh start:** the server sends the page before React runs, so a small inline script hides the content first if the app has to lock.
- **The cover goes up whenever the app is hidden** and comes off on return if less than 5 minutes passed. This also helps hide the content in the iOS app switcher, but iOS decides when it takes that picture.
- While signed in, the server only accepts that user's passkeys. Otherwise, on a shared phone, anyone's passkey would reveal the open page.
- Unlocking uses the normal passkey or password sign-in, verified by the server. It therefore needs a connection, like the rest of the app.

## Limits to know about

- iOS lets the phone's passcode replace Face ID. Someone who knows the passcode can unlock the app.
- Syncing is done by the password manager, not by this app. A passkey saved in iCloud Keychain works on the user's Apple devices. A browser that uses a different password manager may need its own passkey, added from the profile.
- Passkeys do not work on Vercel preview URLs, and previews do not have the new table. The profile card shows its own error there and the rest of the profile keeps working.

## Not included

- Suggesting passkeys while typing in the username field.
- Locking the computer's browser.
- Choosing the number of minutes, or locking only some apps such as Finances.
- Removing the password from an account.

## Testing

- **Unit:** the domain function, the lock decision (off, not installed, fresh start, before and after 5 minutes, invalid stored data), when the prompt shows, and the replaced session with `better-auth`'s memory adapter.
- **In a desktop browser:** Chrome's virtual authenticator on `https://localhost:3000` to add, sign in, unlock and remove.
- **On the iPhone, after deploying:** accept the prompt in the installed app, log out and back in, a quick app switch, 5 minutes away, a fresh start, and cancelling Face ID. Then Touch ID on the Mac with the same passkey.

## Before merging

- `BETTER_AUTH_URL` in Vercel's production environment must be an `almarto.es` address. Otherwise passkeys are tied to the wrong domain and fail.
