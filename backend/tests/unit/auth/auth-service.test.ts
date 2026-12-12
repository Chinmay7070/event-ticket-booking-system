import { describe, expect, it, vi } from 'vitest';
import { createAuthService } from '../../../src/modules/auth/auth.service.js';
import { DuplicateEmailError } from '../../../src/modules/auth/user.repository.js';
import { AppError } from '../../../src/shared/errors/app-error.js';
import {
  createFakePasswordHasher,
  createFakeTokenService,
  createFakeUserRepository,
} from '../../helpers/auth-fakes.js';

function setup() {
  const users = createFakeUserRepository();
  const hasher = createFakePasswordHasher();
  const tokens = createFakeTokenService();
  const service = createAuthService({ users, hasher, tokens });
  return { users, hasher, tokens, service };
}

/** Awaits a promise that must reject with an AppError, and returns that error. */
async function appErrorFrom(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    return error as AppError;
  }
  throw new Error('Expected the promise to reject');
}

// Fake credentials that exist only in this test file.
const registration = { name: 'Asha Rao', email: 'asha@example.com', password: 'pass-word-123' };

describe('register', () => {
  it('stores the user with a hashed password, never the plain one', async () => {
    const { users, service } = setup();

    await service.register(registration);

    expect(users.create).toHaveBeenCalledWith({
      name: 'Asha Rao',
      email: 'asha@example.com',
      passwordHash: 'hashed:pass-word-123',
    });
  });

  it('returns a token and the public user, with the USER role and no password hash', async () => {
    const { service } = setup();

    const result = await service.register(registration);

    expect(result).toEqual({
      token: `token:${result.user.id}:USER`,
      user: { id: expect.any(String), name: 'Asha Rao', email: 'asha@example.com', role: 'USER' },
    });
    expect(JSON.stringify(result)).not.toContain('hashed:');
    expect(JSON.stringify(result)).not.toContain('passwordHash');
  });

  it('signs the token with the new user id and role', async () => {
    const { tokens, service } = setup();

    const { user } = await service.register(registration);

    expect(tokens.sign).toHaveBeenCalledWith({ sub: user.id, role: 'USER' });
  });

  it('never passes a role to the repository', async () => {
    const { users, service } = setup();

    // Even if a caller smuggles a role past the type system, it must be ignored.
    await service.register({ ...registration, role: 'ADMIN' } as typeof registration);

    const [created] = vi.mocked(users.create).mock.calls[0] ?? [];
    expect(created).not.toHaveProperty('role');
    expect(users.records[0]?.role).toBe('USER');
  });

  it('answers 409 when the email is already registered, without creating anything', async () => {
    const { users, service } = setup();
    users.seed({ email: registration.email });

    const error = await appErrorFrom(service.register(registration));

    expect(error.statusCode).toBe(409);
    expect(error.code).toBe('EMAIL_TAKEN');
    expect(error.message).toBe('An account with this email already exists');
    expect(users.create).not.toHaveBeenCalled();
  });

  it('answers the same 409 when the insert loses a race on the unique index', async () => {
    const { users, service } = setup();
    // The email looked free, but another request inserted it first.
    vi.mocked(users.create).mockRejectedValueOnce(new DuplicateEmailError());

    const error = await appErrorFrom(service.register(registration));

    expect(error.statusCode).toBe(409);
    expect(error.code).toBe('EMAIL_TAKEN');
    expect(error.message).toBe('An account with this email already exists');
  });

  it('lets unexpected repository errors through instead of calling them a duplicate', async () => {
    const { users, service } = setup();
    vi.mocked(users.create).mockRejectedValueOnce(new Error('connection lost'));

    await expect(service.register(registration)).rejects.toThrow('connection lost');
  });
});
