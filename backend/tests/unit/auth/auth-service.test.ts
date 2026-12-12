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

describe('login', () => {
  const credentials = { email: 'asha@example.com', password: 'pass-word-123' };

  /** A service whose repository already holds a user that can log in with `credentials`. */
  function setupWithUser(role: 'USER' | 'ADMIN' = 'USER') {
    const context = setup();
    const user = context.users.seed({
      email: credentials.email,
      name: 'Asha Rao',
      passwordHash: `hashed:${credentials.password}`,
      role,
    });
    return { ...context, user };
  }

  it('returns a token and the public user for the right credentials', async () => {
    const { service, user } = setupWithUser();

    const result = await service.login(credentials);

    expect(result).toEqual({
      token: `token:${user.id}:USER`,
      user: { id: user.id, name: 'Asha Rao', email: credentials.email, role: 'USER' },
    });
    expect(JSON.stringify(result)).not.toContain('hashed:');
    expect(JSON.stringify(result)).not.toContain('passwordHash');
  });

  it('puts the stored role in the token, so an admin gets an admin token', async () => {
    const { service, tokens, user } = setupWithUser('ADMIN');

    const result = await service.login(credentials);

    expect(result.user.role).toBe('ADMIN');
    expect(tokens.sign).toHaveBeenCalledWith({ sub: user.id, role: 'ADMIN' });
  });

  it('answers 401 "Invalid email or password" for an unknown email', async () => {
    const { service } = setup();

    const error = await appErrorFrom(service.login(credentials));

    expect(error.statusCode).toBe(401);
    expect(error.code).toBe('INVALID_CREDENTIALS');
    expect(error.message).toBe('Invalid email or password');
  });

  it('answers 401 with the same message for a wrong password', async () => {
    const { service } = setupWithUser();

    const error = await appErrorFrom(service.login({ ...credentials, password: 'wrong-password' }));

    expect(error.statusCode).toBe(401);
    expect(error.code).toBe('INVALID_CREDENTIALS');
    expect(error.message).toBe('Invalid email or password');
  });

  it('gives a wrong email and a wrong password exactly the same error', async () => {
    const { service } = setupWithUser();

    const wrongEmail = await appErrorFrom(
      service.login({ ...credentials, email: 'someone.else@example.com' }),
    );
    const wrongPassword = await appErrorFrom(
      service.login({ ...credentials, password: 'wrong-password' }),
    );

    expect({ ...wrongEmail, message: wrongEmail.message }).toEqual({
      ...wrongPassword,
      message: wrongPassword.message,
    });
  });

  it('compares the password against the stored hash of a known user, exactly once', async () => {
    const { service, hasher, user } = setupWithUser();

    await service.login(credentials);

    expect(hasher.compare).toHaveBeenCalledTimes(1);
    expect(hasher.compare).toHaveBeenCalledWith(credentials.password, user.passwordHash);
  });

  it('still runs one bcrypt compare for an unknown email, so timing does not reveal it', async () => {
    const { service, hasher } = setup();

    await appErrorFrom(service.login(credentials));

    expect(hasher.compare).toHaveBeenCalledTimes(1);
    // The compare used a real hash made by the hasher (the precomputed dummy), not nothing.
    const [firstHashed] = vi.mocked(hasher.hash).mock.results;
    const dummyHash = await firstHashed?.value;
    expect(typeof dummyHash).toBe('string');
    expect(hasher.compare).toHaveBeenCalledWith(credentials.password, dummyHash);
  });

  it('precomputes the dummy hash once, not on every failed login', async () => {
    const { service, hasher } = setup();

    await appErrorFrom(service.login(credentials));
    await appErrorFrom(service.login(credentials));

    expect(hasher.hash).toHaveBeenCalledTimes(1);
    expect(hasher.compare).toHaveBeenCalledTimes(2);
  });

  it('lets unexpected repository errors through', async () => {
    const { service, users } = setup();
    vi.mocked(users.findByEmail).mockRejectedValueOnce(new Error('connection lost'));

    await expect(service.login(credentials)).rejects.toThrow('connection lost');
  });
});

describe('getCurrentUser', () => {
  it('returns the public user loaded from the repository', async () => {
    const { users, service } = setup();
    const stored = users.seed({ email: 'asha@example.com', name: 'Asha Rao', role: 'ADMIN' });

    const user = await service.getCurrentUser(stored.id);

    expect(user).toEqual({
      id: stored.id,
      name: 'Asha Rao',
      email: 'asha@example.com',
      role: 'ADMIN',
    });
    expect(user).not.toHaveProperty('passwordHash');
  });

  it('reads the role from the database, not from the token', async () => {
    const { users, service } = setup();
    const stored = users.seed({ email: 'asha@example.com', role: 'USER' });

    // The user is promoted after the token was issued; /me shows the current role.
    stored.role = 'ADMIN';

    await expect(service.getCurrentUser(stored.id)).resolves.toMatchObject({ role: 'ADMIN' });
  });

  it('answers 401 when the user no longer exists, like any other bad token', async () => {
    const { service } = setup();

    const error = await appErrorFrom(
      service.getCurrentUser('5f1c2f9e-3a77-4a52-9d1e-0c2b7a1d9e11'),
    );

    expect(error.statusCode).toBe(401);
    expect(error.code).toBe('INVALID_TOKEN');
    expect(error.message).toBe('Invalid or expired token');
  });
});
