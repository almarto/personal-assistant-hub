import { Pool } from "pg";

import { withExplicitSslMode } from "@/lib/database-url";

export const pool = new Pool({
  connectionString: withExplicitSslMode(process.env.DATABASE_URL),
  ssl:
    process.env.NODE_ENV === "production"
      ? { rejectUnauthorized: false }
      : undefined,
});

// The pool replaces a connection the server dropped while it sat idle, but
// without a listener the error event would crash the process.
pool.on("error", (error) => {
  console.error("Idle database connection failed:", error);
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const query = (text: string, params?: any[]) => pool.query(text, params);

export type QueryFunction = typeof query;

/**
 * Runs `work` in a transaction: everything done through the query function it
 * receives is saved together, or not at all when it throws.
 */
export async function withTransaction<T>(
  work: (query: QueryFunction) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work((text, params) => client.query(text, params));
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
