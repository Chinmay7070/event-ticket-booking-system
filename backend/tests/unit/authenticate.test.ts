import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { describe, expect, it, vi } from 'vitest';
import { createAuthenticate } from '../../src/middleware/authenticate.js';
import { createTokenService } from '../../src/modules/auth/token-service.js';
import { AppError } from '../../src/shared/errors/app-error.js';
import { createFakeTokenService } from '../helpers/auth-fakes.js';

const userId = '5f1c2f9e-3a77-4a52-9d1e-0c2b7a1d9e11';

/** Runs the middleware against a fake request and returns what it did. */
function run(authenticate: ReturnType<typeof createAuthenticate>, authorization?: string) {
  const req = { headers: authorization === undefined ? {} : { authorization } } as Request;
  // NextFunction is overloaded, so the mock is typed by what the middleware passes.
  const next = vi.fn<(error?: unknown) => void>();
  authenticate(req, {} as Response, next as NextFunction);
  return { req, next };
}

/** The AppError the middleware passed to next(), failing the test if there was none. */
function errorPassedTo(next: ReturnType<typeof vi.fn<(error?: unknown) => void>>): AppError {
  expect(next).toHaveBeenCalledTimes(1);
  const [error] = next.mock.calls[0] ?? [];
  expect(error).toBeInstanceOf(AppError);
  return error as AppError;
}

describe('authenticate with a fake token service', () => {
  const tokens = createFakeTokenService();
  const authenticate = createAuthenticate(tokens);

  it('attaches { id, role } to the request and continues', () => {
    const { req, next } = run(authenticate, `Bearer token:${userId}:ADMIN`);

    expect(req.user).toEqual({ id: userId, role: 'ADMIN' });
    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
  });

  it('hands only the token part of the header to the token service', () => {
    run(authenticate, `Bearer token:${userId}:USER`);

    expect(tokens.verify).toHaveBeenLastCalledWith(`token:${userId}:USER`);
  });

  it('accepts the scheme in any letter case', () => {
    const { req } = run(authenticate, `bearer token:${userId}:USER`);

    expect(req.user).toEqual({ id: userId, role: 'USER' });
  });

  it('answers 401 when the Authorization header is missing', () => {
    const { req, next } = run(authenticate);

    const error = errorPassedTo(next);
    expect(error.statusCode).toBe(401);
    expect(error.message).toBe('Authentication required');
    expect(req.user).toBeUndefined();
  });

  it.each([
    ['an empty header', ''],
    ['the scheme alone', 'Bearer'],
    ['the scheme and a space', 'Bearer '],
    ['a different scheme', `Basic token:${userId}:USER`],
    ['no scheme', `token:${userId}:USER`],
    ['extra parts after the token', `Bearer token:${userId}:USER extra`],
    ['two spaces inside', `Bearer  token:${userId}:USER`],
  ])('answers 401 for %s, without asking the token service', (_label, header) => {
    const verify = vi.fn();
    const { req, next } = run(createAuthenticate({ verify }), header);

    expect(errorPassedTo(next).statusCode).toBe(401);
    expect(verify).not.toHaveBeenCalled();
    expect(req.user).toBeUndefined();
  });

  it('answers 401 when the token service rejects the token', () => {
    const { req, next } = run(authenticate, 'Bearer not-a-valid-token');

    const error = errorPassedTo(next);
    expect(error.statusCode).toBe(401);
    expect(error.message).toBe('Invalid or expired token');
    expect(req.user).toBeUndefined();
  });

  it('does not hide unexpected failures as 401s', () => {
    const boom = new Error('verifier crashed');
    const authenticateWithBug = createAuthenticate({
      verify: () => {
        throw boom;
      },
    });

    const { next } = run(authenticateWithBug, 'Bearer anything');

    expect(next).toHaveBeenCalledWith(boom);
  });
});

describe('authenticate with the real token service', () => {
  // Fake secrets that exist only in this test file.
  const secret = 'unit-test-secret-0123456789-0123456789';
  const authenticate = createAuthenticate(createTokenService({ secret, expiresIn: '1h' }));

  it('accepts a token the service signed', () => {
    const token = createTokenService({ secret, expiresIn: '1h' }).sign({
      sub: userId,
      role: 'USER',
    });

    const { req, next } = run(authenticate, `Bearer ${token}`);

    expect(req.user).toEqual({ id: userId, role: 'USER' });
    expect(next).toHaveBeenCalledWith();
  });

  it('answers 401 for an expired token', () => {
    const expired = jwt.sign({ role: 'USER' }, secret, {
      algorithm: 'HS256',
      subject: userId,
      expiresIn: -60,
    });

    const { req, next } = run(authenticate, `Bearer ${expired}`);

    expect(errorPassedTo(next).statusCode).toBe(401);
    expect(req.user).toBeUndefined();
  });

  it('answers 401 for a token signed with another secret', () => {
    const forged = jwt.sign({ role: 'ADMIN' }, 'some-other-secret-0123456789-0123456789', {
      algorithm: 'HS256',
      subject: userId,
      expiresIn: '1h',
    });

    const { req, next } = run(authenticate, `Bearer ${forged}`);

    expect(errorPassedTo(next).statusCode).toBe(401);
    expect(req.user).toBeUndefined();
  });
});
