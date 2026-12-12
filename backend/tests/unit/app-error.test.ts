import { describe, expect, it } from 'vitest';
import { AppError } from '../../src/shared/errors/app-error.js';

describe('AppError', () => {
  it('carries a status code, a machine-readable code and a message', () => {
    const error = new AppError(409, 'EVENT_CODE_TAKEN', 'Event code already exists');

    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(AppError);
    expect(error.statusCode).toBe(409);
    expect(error.code).toBe('EVENT_CODE_TAKEN');
    expect(error.message).toBe('Event code already exists');
    expect(error.details).toBeUndefined();
  });

  it('keeps optional details', () => {
    const error = new AppError(400, 'VALIDATION_ERROR', 'Invalid input', [
      { path: 'tickets', message: 'must be at least 1' },
    ]);

    expect(error.details).toEqual([{ path: 'tickets', message: 'must be at least 1' }]);
  });

  it.each([
    ['badRequest', 400, 'BAD_REQUEST'],
    ['unauthorized', 401, 'UNAUTHORIZED'],
    ['forbidden', 403, 'FORBIDDEN'],
    ['notFound', 404, 'NOT_FOUND'],
    ['conflict', 409, 'CONFLICT'],
  ] as const)('%s() builds a %i error with code %s', (factory, status, code) => {
    const error = AppError[factory]('Something went wrong');

    expect(error.statusCode).toBe(status);
    expect(error.code).toBe(code);
    expect(error.message).toBe('Something went wrong');
  });

  it('lets a factory override the default code', () => {
    const error = AppError.conflict('Event code already exists', { code: 'EVENT_CODE_TAKEN' });

    expect(error.statusCode).toBe(409);
    expect(error.code).toBe('EVENT_CODE_TAKEN');
  });
});
