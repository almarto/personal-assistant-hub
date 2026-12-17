/**
 * pg treats these SSL modes as `verify-full` and warns on every start that its
 * next major version will check less. Naming the mode keeps today's check.
 */
export function withExplicitSslMode(
  databaseUrl: string | undefined
): string | undefined {
  if (databaseUrl?.includes("uselibpqcompat=true")) return databaseUrl;
  return databaseUrl?.replace(
    /([?&]sslmode=)(?:prefer|require|verify-ca)(?=&|$)/,
    "$1verify-full"
  );
}
