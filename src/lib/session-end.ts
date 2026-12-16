import { clearLastPage } from "./last-page";

/** What the app does in the browser when the session ends. */

interface SessionResult {
  data: unknown;
  error: { status?: number } | null;
}

const SIGN_IN_PATH = "/auth/signin";
const UNAUTHORIZED = 401;

// Both ways out load a new page, which resets this flag and the cached session.
let loggingOut = false;

/** True only when the server answered that there is no session. */
export async function isSessionGone(
  check: () => Promise<SessionResult>
): Promise<boolean> {
  try {
    const { data, error } = await check();
    return error ? error.status === UNAUTHORIZED : data === null;
  } catch (error) {
    console.error("Checking the session failed:", error);
    return false;
  }
}

/**
 * The sign-in page in the current language, coming back to the given page.
 * `callbackUrl` has no locale because the router adds it.
 */
export function signInPath(pathname: string, search: string): string {
  const [, locale, ...segments] = pathname.split("/");
  const callbackUrl = `/${segments.join("/")}${search}`;
  return `/${locale}${SIGN_IN_PATH}?callbackUrl=${encodeURIComponent(callbackUrl)}`;
}

export function goToSignIn(): void {
  const { pathname, search } = window.location;
  if (pathname.endsWith(SIGN_IN_PATH)) return;
  window.location.replace(signInPath(pathname, search));
}

/** Whether the user is logging out, as opposed to their session expiring. */
export function isLoggingOut(): boolean {
  return loggingOut;
}

export async function logOut(
  signOut: () => Promise<{ error: unknown }>
): Promise<void> {
  loggingOut = true;
  try {
    const { error } = await signOut();
    loggingOut = !error;
  } catch (error) {
    loggingOut = false;
    throw error;
  }
  if (!loggingOut) return;

  clearLastPage();
  // A full load, unlike the router, also drops the signed-out user's pages.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/");
}
