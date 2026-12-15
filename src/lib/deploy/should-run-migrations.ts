/**
 * Only a production deployment may migrate: previews run on their own copy of
 * the database (a Neon branch).
 */
export function shouldRunDeployMigrations(
  env: Record<string, string | undefined>
): boolean {
  return env.VERCEL_ENV === "production";
}
