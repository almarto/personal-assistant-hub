import { headers } from "next/headers";
import { cache } from "react";

import { auth } from "@/lib/auth";

/**
 * The current session, looked up once per render however many layouts, pages
 * and guards ask for it. Outside a render (server actions, route handlers)
 * React does not memoize, so every call reads the DB.
 *
 * It only reads: renewing the session here would extend it in the database
 * without sending the browser a new cookie, and the browser's own check would
 * then find nothing to renew. The cookie would expire while the app is in use.
 */
export const getSession = cache(async () =>
  auth.api.getSession({
    headers: await headers(),
    query: { disableRefresh: true },
  })
);
