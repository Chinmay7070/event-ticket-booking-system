/**
 * Postgres SQLSTATE codes for the constraint failures the app reacts to.
 * Comparing SQLSTATE codes keeps the checks independent of message wording.
 */
export const SqlState = {
  UNIQUE_VIOLATION: '23505',
  FOREIGN_KEY_VIOLATION: '23503',
  CHECK_VIOLATION: '23514',
} as const;

/**
 * Prisma reports unique and foreign-key failures with its own codes when it
 * can map them. There is no clean code for a CHECK violation.
 */
const PRISMA_CODE_TO_SQLSTATE: Record<string, string> = {
  P2002: SqlState.UNIQUE_VIOLATION,
  P2003: SqlState.FOREIGN_KEY_VIOLATION,
};

interface PrismaErrorShape {
  code?: unknown;
  meta?: { driverAdapterError?: { cause?: { code?: unknown } } } | null;
}

/**
 * Returns the Postgres SQLSTATE behind a Prisma error, or undefined.
 * With the pg driver adapter, Prisma 7 can wrap the failure as P2010 and put
 * the SQLSTATE at meta.driverAdapterError.cause.code. That value is the most
 * precise one, so it wins over the Prisma code.
 */
export function sqlStateOf(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }
  const { code, meta } = error as PrismaErrorShape;
  const fromDriver = meta?.driverAdapterError?.cause?.code;
  if (typeof fromDriver === 'string') {
    return fromDriver;
  }
  return typeof code === 'string' ? PRISMA_CODE_TO_SQLSTATE[code] : undefined;
}

/** True when an insert or update broke a UNIQUE constraint or index. */
export function isUniqueViolation(error: unknown): boolean {
  return sqlStateOf(error) === SqlState.UNIQUE_VIOLATION;
}

/** True when a row points at a parent row that does not exist (or is still referenced). */
export function isForeignKeyViolation(error: unknown): boolean {
  return sqlStateOf(error) === SqlState.FOREIGN_KEY_VIOLATION;
}

/** True when a row broke a CHECK constraint, such as seats_available >= 0. */
export function isCheckViolation(error: unknown): boolean {
  return sqlStateOf(error) === SqlState.CHECK_VIOLATION;
}
