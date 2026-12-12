// The SQLSTATE logic lives in production code now; the schema tests reuse it.
export { SqlState, sqlStateOf } from '../../src/shared/database/db-errors.js';

/** Runs an action that should fail and returns the error it threw. */
export async function captureError(action: () => Promise<unknown>): Promise<unknown> {
  try {
    await action();
  } catch (error) {
    return error;
  }
  throw new Error('Expected the action to be rejected, but it succeeded');
}
