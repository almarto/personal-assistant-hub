const PREFIX = "tp_guest_";

/** The cookie that lets someone without an account open one trip. */
export function guestCookieName(tripId: string): string {
  return `${PREFIX}${tripId}`;
}

/** The trips that the given cookies may open as a guest. */
export function guestTripIds(cookieNames: string[]): string[] {
  return cookieNames
    .filter((name) => name.startsWith(PREFIX))
    .map((name) => name.slice(PREFIX.length));
}
