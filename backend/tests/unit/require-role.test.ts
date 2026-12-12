import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { requireRole } from '../../src/middleware/require-role.js';
import type { AuthUser } from '../../src/modules/auth/auth.types.js';
import { AppError } from '../../src/shared/errors/app-error.js';

/** Runs the middleware for a request that is (or is not) authenticated as `user`. */
function run(middleware: ReturnType<typeof requireRole>, user?: AuthUser) {
  const req = { user } as Request;
  const next = vi.fn<(error?: unknown) => void>();
  middleware(req, {} as Response, next as NextFunction);
  return next;
}

const admin: AuthUser = { id: 'admin-id', role: 'ADMIN' };
const regularUser: AuthUser = { id: 'user-id', role: 'USER' };

describe('requireRole("ADMIN")', () => {
  const adminOnly = requireRole('ADMIN');

  it('lets an admin through', () => {
    const next = run(adminOnly, admin);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
  });

  it('answers 403 for an authenticated non-admin', () => {
    const next = run(adminOnly, regularUser);

    const [error] = next.mock.calls[0] ?? [];
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).statusCode).toBe(403);
    expect((error as AppError).code).toBe('FORBIDDEN');
    expect((error as AppError).message).toBe('You do not have permission to do this');
  });

  it('answers 401, not 403, when nobody is authenticated', () => {
    // This means authenticate() was not mounted before it, or it did not run.
    const next = run(adminOnly, undefined);

    const [error] = next.mock.calls[0] ?? [];
    expect((error as AppError).statusCode).toBe(401);
  });
});

describe('requireRole with several roles', () => {
  const either = requireRole('ADMIN', 'USER');

  it('lets any listed role through', () => {
    expect(run(either, admin)).toHaveBeenCalledWith();
    expect(run(either, regularUser)).toHaveBeenCalledWith();
  });
});

describe('requireRole("USER")', () => {
  it('rejects an admin, because only the listed roles pass', () => {
    const next = run(requireRole('USER'), admin);

    const [error] = next.mock.calls[0] ?? [];
    expect((error as AppError).statusCode).toBe(403);
  });
});
