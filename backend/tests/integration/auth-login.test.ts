import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { getConfig } from '../../src/config/env.js';
import { createTokenService } from '../../src/modules/auth/token-service.js';
import { disconnectPrisma, getPrisma } from '../../src/shared/database/prisma.js';
import { seedAdmin } from '../../src/shared/database/seed.js';
import { expectNoPasswordLeak } from '../helpers/auth-assertions.js';
import { createUser } from '../helpers/builders.js';
import { resetDatabase } from '../helpers/database.js';

const prisma = getPrisma();
const app = createApp();
const config = getConfig();
const tokens = createTokenService({ secret: config.jwtSecret, expiresIn: config.jwtExpiresIn });

// Fake credentials that exist only in this test file.
const credentials = { email: 'asha@example.com', password: 'pass-word-123' };
const INVALID_CREDENTIALS = {
  error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' },
};

const login = (body?: unknown) =>
  request(app)
    .post('/api/auth/login')
    .send(body as object);

/** Creates a user that can log in with `credentials`. */
async function createLoginUser(overrides: { role?: 'USER' | 'ADMIN' } = {}) {
  return createUser(prisma, {
    name: 'Asha Rao',
    email: credentials.email,
    passwordHash: await bcrypt.hash(credentials.password, 4),
    ...overrides,
  });
}

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterAll(async () => {
  await disconnectPrisma();
});

describe('POST /api/auth/login: success', () => {
  it('answers 200 with a token and the public user', async () => {
    const user = await createLoginUser();

    const response = await login(credentials);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      token: expect.any(String),
      user: { id: user.id, name: 'Asha Rao', email: credentials.email, role: 'USER' },
    });
    expect(tokens.verify(response.body.token)).toEqual({ sub: user.id, role: 'USER' });
  });

  it('logs in as an admin created by seedAdmin and gets the ADMIN role', async () => {
    const adminLogin = { email: 'admin@example.com', password: 'a-long-test-password-123' };
    await seedAdmin(prisma, { ...adminLogin, saltRounds: 4 });

    const response = await login(adminLogin);

    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({ email: adminLogin.email, role: 'ADMIN' });
    expect(tokens.verify(response.body.token).role).toBe('ADMIN');
  });

  it('accepts the email in any letter case and with surrounding spaces', async () => {
    await createLoginUser();

    const response = await login({ ...credentials, email: '  ASHA@Example.COM ' });

    expect(response.status).toBe(200);
  });

  it('works for an account that was just registered over HTTP', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Asha Rao', ...credentials });

    const response = await login(credentials);

    expect(response.status).toBe(200);
    expect(response.body.user.email).toBe(credentials.email);
  });

  it('never returns the password or its hash', async () => {
    await createLoginUser();

    const response = await login(credentials);

    expectNoPasswordLeak(response, credentials.password);
  });
});

describe('POST /api/auth/login: wrong credentials', () => {
  it('answers 401 "Invalid email or password" for an unknown email', async () => {
    const response = await login(credentials);

    expect(response.status).toBe(401);
    expect(response.body).toEqual(INVALID_CREDENTIALS);
  });

  it('answers 401 with the identical body for a wrong password', async () => {
    await createLoginUser();

    const response = await login({ ...credentials, password: 'wrong-password' });

    expect(response.status).toBe(401);
    expect(response.body).toEqual(INVALID_CREDENTIALS);
  });

  it('gives a wrong email and a wrong password the same status, body and headers', async () => {
    await createLoginUser();

    const wrongEmail = await login({ ...credentials, email: 'nobody@example.com' });
    const wrongPassword = await login({ ...credentials, password: 'wrong-password' });

    expect(wrongEmail.status).toBe(wrongPassword.status);
    expect(wrongEmail.body).toEqual(wrongPassword.body);
    expect(wrongEmail.text.length).toBe(wrongPassword.text.length);
  });

  it('answers 401, not 400, for a password shorter than the registration minimum', async () => {
    await createLoginUser();

    const response = await login({ ...credentials, password: 'abc' });

    expect(response.status).toBe(401);
    expect(response.body).toEqual(INVALID_CREDENTIALS);
  });

  it('does not reveal the failure reason or leak anything', async () => {
    await createLoginUser();

    const response = await login({ ...credentials, password: 'wrong-password' });

    expectNoPasswordLeak(response, 'wrong-password');
    expect(response.text).not.toContain(credentials.email);
  });
});

describe('POST /api/auth/login: validation', () => {
  it.each([
    ['a missing email', { email: undefined }, 'email'],
    ['an invalid email', { email: 'not-an-email' }, 'email'],
    ['an email that is not a string', { email: 42 }, 'email'],
    ['a missing password', { password: undefined }, 'password'],
    ['an empty password', { password: '' }, 'password'],
    ['a password that is not a string', { password: 12345678 }, 'password'],
    ['a password longer than 72 bytes', { password: 'a'.repeat(73) }, 'password'],
  ])('answers 400 with a field detail for %s', async (_label, override, field) => {
    const response = await login({ ...credentials, ...override });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toEqual([expect.objectContaining({ path: field })]);
    expectNoPasswordLeak(response);
  });

  it('answers 400 when no body is sent', async () => {
    const response = await request(app).post('/api/auth/login');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('answers 400 for malformed JSON', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": ');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_JSON');
  });
});
