import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { createTokenService } from '../../../src/modules/auth/token-service.js';
import { AppError } from '../../../src/shared/errors/app-error.js';

// Fake secrets that exist only in this test file.
const secret = 'unit-test-secret-0123456789-0123456789';
const otherSecret = 'a-different-secret-0123456789-0123456789';
const userId = '5f1c2f9e-3a77-4a52-9d1e-0c2b7a1d9e11';

const tokens = createTokenService({ secret, expiresIn: '1h' });

function base64url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

/** Runs verify and returns the AppError it throws, failing the test if it does not throw. */
function rejection(token: string): AppError {
  try {
    tokens.verify(token);
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    return error as AppError;
  }
  throw new Error('Expected verify to throw');
}

describe('sign', () => {
  it('signs a JWT with the HS256 algorithm', () => {
    const token = tokens.sign({ sub: userId, role: 'USER' });

    const header = jwt.decode(token, { complete: true })?.header;
    expect(header?.alg).toBe('HS256');
  });

  it('puts only the user id (sub), the role and the timestamps in the payload', () => {
    const token = tokens.sign({ sub: userId, role: 'ADMIN' });

    const payload = jwt.decode(token) as Record<string, unknown>;
    expect(Object.keys(payload).sort()).toEqual(['exp', 'iat', 'role', 'sub']);
    expect(payload.sub).toBe(userId);
    expect(payload.role).toBe('ADMIN');
  });

  it.each([
    ['1h', 3600],
    ['15m', 900],
    ['7d', 604_800],
    ['90s', 90],
  ])('expires after %s', (expiresIn, seconds) => {
    const token = createTokenService({ secret, expiresIn }).sign({ sub: userId, role: 'USER' });

    const { iat, exp } = jwt.decode(token) as { iat: number; exp: number };
    expect(exp - iat).toBe(seconds);
  });

  it('is verifiable with the same secret', () => {
    const token = tokens.sign({ sub: userId, role: 'USER' });

    expect(() => jwt.verify(token, secret, { algorithms: ['HS256'] })).not.toThrow();
  });
});

describe('verify', () => {
  it('returns the payload that was signed', () => {
    const token = tokens.sign({ sub: userId, role: 'ADMIN' });

    expect(tokens.verify(token)).toEqual({ sub: userId, role: 'ADMIN' });
  });

  it('rejects an expired token with a 401', () => {
    const expired = jwt.sign({ sub: userId, role: 'USER' }, secret, {
      algorithm: 'HS256',
      expiresIn: -60,
    });

    const error = rejection(expired);

    expect(error.statusCode).toBe(401);
    expect(error.message).toBe('Invalid or expired token');
  });

  it('rejects a token signed with another secret', () => {
    const forged = jwt.sign({ sub: userId, role: 'ADMIN' }, otherSecret, { algorithm: 'HS256' });

    expect(rejection(forged).statusCode).toBe(401);
  });

  it('rejects an unsigned token (alg "none")', () => {
    const unsigned = `${base64url({ alg: 'none', typ: 'JWT' })}.${base64url({ sub: userId, role: 'ADMIN' })}.`;

    expect(rejection(unsigned).statusCode).toBe(401);
  });

  it('rejects a token signed with another algorithm, even with the right secret', () => {
    const hs512 = jwt.sign({ sub: userId, role: 'USER' }, secret, { algorithm: 'HS512' });

    expect(rejection(hs512).statusCode).toBe(401);
  });

  it('rejects a token whose payload was edited after signing', () => {
    const [header, , signature] = tokens.sign({ sub: userId, role: 'USER' }).split('.');
    const tamperedPayload = base64url({ sub: userId, role: 'ADMIN', exp: 4_102_444_800 });

    expect(rejection(`${header}.${tamperedPayload}.${signature}`).statusCode).toBe(401);
  });

  it.each([
    ['an empty string', ''],
    ['random text', 'not-a-token'],
    ['two segments', 'abc.def'],
    ['four segments', 'a.b.c.d'],
  ])('rejects %s', (_label, token) => {
    expect(rejection(token).statusCode).toBe(401);
  });

  it.each([
    ['no role', { sub: userId }],
    ['an unknown role', { sub: userId, role: 'SUPERUSER' }],
    ['no sub', { role: 'USER' }],
    ['a non-string sub', { sub: 42, role: 'USER' }],
    ['an empty sub', { sub: '', role: 'USER' }],
  ])('rejects a correctly signed token with %s', (_label, payload) => {
    const token = jwt.sign(payload, secret, { algorithm: 'HS256', expiresIn: '1h' });

    expect(rejection(token).statusCode).toBe(401);
  });

  it('never reveals why a token was rejected', () => {
    const expired = jwt.sign({ sub: userId, role: 'USER' }, secret, { expiresIn: -60 });
    const forged = jwt.sign({ sub: userId, role: 'USER' }, otherSecret);

    expect(rejection(expired).message).toBe(rejection(forged).message);
  });
});

describe('createTokenService', () => {
  it('rejects an empty secret', () => {
    expect(() => createTokenService({ secret: '', expiresIn: '1h' })).toThrow(/secret/i);
  });

  it.each(['', '1', 'h', '1w', '-5m', '1.5h', 'forever'])(
    'rejects the expiry "%s"',
    (expiresIn) => {
      expect(() => createTokenService({ secret, expiresIn })).toThrow(/expir/i);
    },
  );
});
