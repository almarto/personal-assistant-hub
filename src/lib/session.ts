import { headers } from "next/headers";
import { cache } from "react";

import { auth } from "@/lib/auth";

/**
 * The current session, looked up once per render however many layouts, pages
 * and guards ask for it. Outside a render (server actions, route handlers)
 * React does not memoize, so every call reads the DB.
 */
export const getSession = cache(async () =>
  auth.api.getSession({ headers: await headers() })
);
