const DAY_IN_SECONDS = 60 * 60 * 24;

/** How long a login lasts, in seconds, counted from the last use. */
export const SESSION_OPTIONS = {
  expiresIn: 30 * DAY_IN_SECONDS,
  /** A session is renewed at most once in this period. */
  updateAge: DAY_IN_SECONDS,
};
