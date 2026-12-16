import { pool } from "@/lib/db";
import { User } from "@/lib/types/user";

export { type User };

export async function getUserByEmail(email: string): Promise<User | null> {
  const result = await pool.query(
    'SELECT id, email, name, role FROM "user" WHERE email = $1',
    [email]
  );
  return result.rows[0] || null;
}

const MAX_USERS = 100;

/**
 * Reads the table directly: `auth.api.listUsers` also renews the session, and
 * during a render the new cookie never reaches the browser (see `getSession`).
 * It does not check permissions, so callers must.
 */
export async function listUsers(): Promise<User[]> {
  const result = await pool.query(
    `SELECT id, name, username, email, role, image, "createdAt", "updatedAt"
     FROM "user"
     ORDER BY "createdAt"
     LIMIT $1`,
    [MAX_USERS]
  );
  return result.rows;
}
