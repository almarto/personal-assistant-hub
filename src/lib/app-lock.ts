import { INSTALLED_QUERY, isInstalledApp } from "./last-page";
import type { PasskeyStatus, SignInResult } from "./passkeys";

/**
 * Locks the installed app on a phone. It covers the screen: the session stays
 * valid underneath, so this stops someone holding the phone, nothing more.
 */

/** How long the app can be hidden before it locks. */
export const APP_LOCK_AFTER_MS = 5 * 60 * 1000;

/** `localStorage`: the lock is on for this phone. */
const APP_LOCK_KEY = "app-lock";
/** `localStorage`: the offer to turn passkeys on was answered here. */
const PROMPT_ANSWERED_KEY = "passkey-prompt-answered";
/** `sessionStorage`: missing on a fresh start and while locked. */
const UNLOCKED_KEY = "app-unlocked";
/** `sessionStorage`: when the app was last hidden. Missing while in use. */
const HIDDEN_AT_KEY = "app-hidden-at";
const PHONE_QUERY = "(pointer: coarse)";
/** On `<html>`, hides the page. See `globals.css`. */
const LOCKED_ATTRIBUTE = "data-app-locked";

interface LockState {
  isEnabled: boolean;
  isPhoneApp: boolean;
  isUnlocked: boolean;
  hiddenAt: string | null;
  now: number;
}

export function shouldLock(state: LockState): boolean {
  const { isEnabled, isPhoneApp, isUnlocked, hiddenAt, now } = state;
  if (!isEnabled || !isPhoneApp) return false;
  if (!isUnlocked) return true;
  if (hiddenAt === null) return false;

  // An unreadable time, or one in the future, locks too.
  const awayMs = now - Number(hiddenAt);
  return !(awayMs >= 0 && awayMs < APP_LOCK_AFTER_MS);
}

export function isPhoneApp(): boolean {
  return isInstalledApp() && window.matchMedia(PHONE_QUERY).matches;
}

export function isAppLockEnabled(): boolean {
  return localStorage.getItem(APP_LOCK_KEY) !== null;
}

export function isPromptAnswered(): boolean {
  return localStorage.getItem(PROMPT_ANSWERED_KEY) !== null;
}

export function markPromptAnswered(): void {
  localStorage.setItem(PROMPT_ANSWERED_KEY, "1");
  notifyListeners();
}

export function enableAppLock(): void {
  localStorage.setItem(APP_LOCK_KEY, "1");
  unlockApp();
  markPromptAnswered();
}

export function disableAppLock(): void {
  localStorage.removeItem(APP_LOCK_KEY);
  markPromptAnswered();
}

let isLocked = false;
/** Whose data the open page shows. Null until the server has answered. */
let pageUserId: string | null = null;
let automaticCheck: Promise<PasskeyStatus> | null = null;
const listeners = new Set<() => void>();

export function isAppLocked(): boolean {
  return isLocked;
}

export function subscribeToAppLock(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notifyListeners(): void {
  listeners.forEach((listener) => listener());
}

function setLocked(locked: boolean): void {
  if (isLocked === locked) return;
  isLocked = locked;
  notifyListeners();
}

// Set on the document rather than through React, so that it applies at once:
// iOS pictures the app for its app switcher as soon as it is hidden.
function hidePage(): void {
  document.documentElement.setAttribute(LOCKED_ATTRIBUTE, "");
}

function showPage(): void {
  document.documentElement.removeAttribute(LOCKED_ATTRIBUTE);
}

function markUnlocked(): void {
  sessionStorage.setItem(UNLOCKED_KEY, "1");
  sessionStorage.removeItem(HIDDEN_AT_KEY);
}

export function unlockApp(): void {
  markUnlocked();
  showPage();
  setLocked(false);
}

/** While locked, a new session doesn't change whose page is underneath. */
export function rememberPageUser(userId: string): void {
  if (pageUserId === null || !isLocked) pageUserId = userId;
}

/**
 * Unlocks after `userId` signed in. If the page isn't known to be theirs, it
 * stays hidden and is loaded again, so that the server checks their access.
 */
export function unlockFor(userId: string): void {
  if (userId === pageUserId) {
    unlockApp();
    return;
  }
  markUnlocked();
  window.location.reload();
}

/**
 * For as long as a lock screen is mounted. Without one, as on a not-found
 * page, a hidden page would leave nothing on the screen to unlock it with.
 */
export function attachLockScreen(): () => void {
  if (isLocked) hidePage();
  return showPage;
}

export function onAppHidden(now: number): void {
  if (isLocked || !isAppLockEnabled() || !isPhoneApp()) return;
  sessionStorage.setItem(HIDDEN_AT_KEY, String(now));
  hidePage();
}

/** Also for a page that has just loaded. */
export function onAppShown(now: number): void {
  if (isLocked) return;

  const locks = shouldLock({
    isEnabled: isAppLockEnabled(),
    isPhoneApp: isPhoneApp(),
    isUnlocked: sessionStorage.getItem(UNLOCKED_KEY) !== null,
    hiddenAt: sessionStorage.getItem(HIDDEN_AT_KEY),
    now,
  });
  sessionStorage.removeItem(HIDDEN_AT_KEY);
  if (!locks) {
    showPage();
    return;
  }

  sessionStorage.removeItem(UNLOCKED_KEY);
  automaticCheck = null;
  hidePage();
  setLocked(true);
}

/**
 * Runs `check` at most once per lock. Reopening on the last page changes the
 * layout, and the new lock screen must wait for the Face ID already showing.
 */
export function unlockAutomatically(
  check: () => Promise<SignInResult>
): Promise<PasskeyStatus> {
  automaticCheck ??= check().then((result) => {
    if (result.status === "ok") unlockFor(result.userId);
    return result.status;
  });
  return automaticCheck;
}

/**
 * The server sends the page before React runs. This hides it first if the app
 * may have to lock; `onAppShown` then decides.
 */
export const HIDE_BEFORE_PAINT_SCRIPT = `try{
if(localStorage.getItem("${APP_LOCK_KEY}")!==null
&&matchMedia("${INSTALLED_QUERY}").matches&&matchMedia("${PHONE_QUERY}").matches
&&(sessionStorage.getItem("${UNLOCKED_KEY}")===null||sessionStorage.getItem("${HIDDEN_AT_KEY}")!==null))
document.documentElement.setAttribute("${LOCKED_ATTRIBUTE}","")
}catch(error){console.error(error)}`;
