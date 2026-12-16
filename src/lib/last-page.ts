import { isLoggingOut } from "./session-end";

/**
 * iOS closes background web apps to free memory and reopens them at home.
 * Remembering the last page lets the installed app continue where it was.
 */

/** How long after the last use the app still reopens on the same page. */
export const RESUME_WINDOW_MS = 12 * 60 * 60 * 1000;

/** `localStorage`: survives iOS closing the app. */
const LAST_PAGE_KEY = "last-page";
/** `sessionStorage`: missing only when the app has just been opened. */
const APP_STARTED_KEY = "app-started";
const HOME_PATH = "/";
/** Where the app opens. Home sends users with only the trip planner there. */
export const LAUNCH_PATHS = [HOME_PATH, "/trip-planner"];
export const INSTALLED_QUERY = "(display-mode: standalone)";

interface LastPage {
  path: string;
  leftAt: number;
}

interface LaunchState {
  stored: string | null;
  now: number;
  currentPath: string;
  isInstalled: boolean;
  hasStarted: boolean;
}

function isLastPage(value: unknown): value is LastPage {
  return (
    typeof value === "object" &&
    value !== null &&
    "path" in value &&
    typeof value.path === "string" &&
    "leftAt" in value &&
    typeof value.leftAt === "number"
  );
}

function parseLastPage(stored: string): LastPage | null {
  try {
    const value: unknown = JSON.parse(stored);
    return isLastPage(value) ? value : null;
  } catch {
    // Not written by this app, so there is no page to go back to.
    return null;
  }
}

/** The page to reopen, or null to stay on the current one. */
export function pathToResume(state: LaunchState): string | null {
  const { stored, now, currentPath, isInstalled, hasStarted } = state;
  const isLaunchPage = LAUNCH_PATHS.includes(currentPath);
  if (!isInstalled || hasStarted || !isLaunchPage || !stored) return null;

  const lastPage = parseLastPage(stored);
  if (!lastPage) return null;

  const { path, leftAt } = lastPage;
  const isOwnPage = path.startsWith("/") && !path.startsWith("//");
  const isRecent = leftAt <= now && now - leftAt < RESUME_WINDOW_MS;
  const isElsewhere = path !== HOME_PATH && path !== currentPath;
  return isOwnPage && isRecent && isElsewhere ? path : null;
}

export function isInstalledApp(): boolean {
  return window.matchMedia(INSTALLED_QUERY).matches;
}

function readLaunchState(
  currentPath: string,
  isInstalled: boolean,
  now: number
): LaunchState {
  return {
    stored: localStorage.getItem(LAST_PAGE_KEY),
    now,
    currentPath,
    isInstalled,
    hasStarted: sessionStorage.getItem(APP_STARTED_KEY) !== null,
  };
}

function markStarted(): void {
  sessionStorage.setItem(APP_STARTED_KEY, "1");
}

/** Does nothing while logging out, when the page is also hidden. */
export function saveLastPage(path: string, now: number): void {
  if (isLoggingOut()) return;
  const lastPage: LastPage = { path, leftAt: now };
  localStorage.setItem(LAST_PAGE_KEY, JSON.stringify(lastPage));
}

export function clearLastPage(): void {
  localStorage.removeItem(LAST_PAGE_KEY);
}

/**
 * Marks the app as started and returns the page to reopen, if any. The page is
 * forgotten once returned: if it fails to open, the next start goes to home.
 */
export function takePathToResume(
  currentPath: string,
  isInstalled: boolean,
  now: number
): string | null {
  const path = pathToResume(readLaunchState(currentPath, isInstalled, now));
  markStarted();
  if (path) clearLastPage();
  return path;
}

/**
 * The same for the signed-out home, limited to the trips a guest can open. Any
 * other page stays saved, to be reopened after signing in.
 */
export function takeTripToResume(
  tripIds: string[],
  isInstalled: boolean,
  now: number
): string | null {
  const path = pathToResume(readLaunchState(HOME_PATH, isInstalled, now));
  if (!path || !tripIds.some((id) => path === `/trips/${id}`)) return null;

  markStarted();
  clearLastPage();
  return path;
}
