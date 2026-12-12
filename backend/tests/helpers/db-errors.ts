/**
 * Postgres SQLSTATE codes for the constraint failures the schema tests expect.
 * Asserting on these codes keeps the tests independent of message wording.
 */
export const SqlState = {
  UNIQUE_VIOLATION: '23505',
  FOREIGN_KEY_VIOLATION: '23503',
  CHECK_VIOLATION: '23514',
} as const;

/** Prisma's own codes, used as a fallback when the driver detail is missing. */
const PRISMA_CODE_TO_SQLSTATE: Record<string, string> = {
  P2002: SqlState.UNIQUE_VIOLATION,
  P2003: SqlState.FOREIGN_KEY_VIOLATION,
};

interface DriverAdapterErrorShape {
  code?: unknown;
  meta?: { driverAdapterError?: { cause?: { code?: unknown } } };
}

/**
 * Returns the Postgres SQLSTATE behind a Prisma error, or undefined.
 * With the pg driver adapter, Prisma puts it at meta.driverAdapterError.cause.code.
 */
export function sqlStateOf(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }
  const { code, meta } = error as DriverAdapterErrorShape;
  const fromDriver = meta?.driverAdapterError?.cause?.code;
  if (typeof fromDriver === 'string') {
    return fromDriver;
  }
  return typeof code === 'string' ? PRISMA_CODE_TO_SQLSTATE[code] : undefined;
}

/** Runs an action that should fail and returns the error it threw. */
export async function captureError(action: () => Promise<unknown>): Promise<unknown> {
  try {
    await action();
  } catch (error) {
    return error;
  }
  throw new Error('Expected the action to be rejected, but it succeeded');
}
