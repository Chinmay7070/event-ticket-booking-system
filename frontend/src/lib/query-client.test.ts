import { describe, expect, it } from 'vitest';
import { ApiError } from './api-client';
import { shouldRetry } from './query-client';

const failure = (status: number) => new ApiError(status, 'CODE', 'message');

describe('shouldRetry', () => {
  it.each([0, 500, 503])('tries a failed load (status %i) once more', (status) => {
    expect(shouldRetry(0, failure(status))).toBe(true);
    expect(shouldRetry(1, failure(status))).toBe(false);
  });

  it.each([400, 401, 404, 429])('does not repeat a request answered with %i', (status) => {
    expect(shouldRetry(0, failure(status))).toBe(false);
  });
});
