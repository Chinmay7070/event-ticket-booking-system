/**
 * Helpers for integration tests that use the real Postgres test database.
 */

/** The part of a Prisma client that resetDatabase() needs. */
export interface RawSqlClient {
  $queryRawUnsafe<T = unknown>(query: string): Promise<T>;
  $executeRawUnsafe(query: string): Promise<number>;
}

/**
 * Throws unless the URL points at a database whose name ends in `_test`.
 * This is the safety net that keeps resetDatabase() away from dev data.
 * The URL is never included in the error message because it holds a password.
 */
export function assertTestDatabaseUrl(databaseUrl: string | undefined): void {
  const refusal = (reason: string) =>
    new Error(`Refusing to wipe the database: ${reason}. Tests may only reset a *_test database.`);

  if (!databaseUrl) {
    throw refusal('DATABASE_URL is not set');
  }

  let databaseName: string;
  try {
    databaseName = decodeURIComponent(new URL(databaseUrl).pathname.replace(/^\//, ''));
  } catch {
    throw refusal('DATABASE_URL is not a valid URL');
  }

  if (!databaseName.endsWith('_test')) {
    throw refusal(`the database name "${databaseName}" does not end in _test`);
  }
}

/** Quotes a Postgres identifier so unusual table names cannot break the SQL. */
function quoteIdentifier(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

/**
 * Empties every table so each test starts from a clean database.
 * Refuses to run unless DATABASE_URL names a *_test database. The Prisma
 * migrations table is left alone, otherwise the schema would look unapplied.
 */
export async function resetDatabase(
  prisma: RawSqlClient,
  databaseUrl: string | undefined = process.env.DATABASE_URL,
): Promise<void> {
  assertTestDatabaseUrl(databaseUrl);

  const tables = await prisma.$queryRawUnsafe<{ tablename: string }[]>(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`,
  );
  if (tables.length === 0) {
    return;
  }

  const tableList = tables.map((table) => quoteIdentifier(table.tablename)).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tableList} RESTART IDENTITY CASCADE`);
}
