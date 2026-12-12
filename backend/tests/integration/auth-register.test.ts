import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { getConfig } from '../../src/config/env.js';
import { createTokenService } from '../../src/modules/auth/token-service.js';
import { disconnectPrisma, getPrisma } from '../../src/shared/database/prisma.js';
import { expectNoPasswordLeak } from '../helpers/auth-assertions.js';
import { createUser } from '../helpers/builders.js';
import { resetDatabase } from '../helpers/database.js';

const prisma = getPrisma();
const app = createApp();
const config = getConfig();
const tokens = createTokenService({ secret: config.jwtSecret, expiresIn: config.jwtExpiresIn });

// Fake credentials that exist only in this test file.
const registration = { name: 'Asha Rao', email: 'asha@example.com', password: 'pass-word-123' };

const register = (body?: unknown) =>
  request(app)
    .post('/api/auth/register')
    .send(body as object);

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterAll(async () => {
  await disconnectPrisma();
});

describe('POST /api/auth/register: success', () => {
  it('answers 201 with a token and the public user', async () => {
    const response = await register(registration);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      token: expect.any(String),
      user: { id: expect.any(String), name: 'Asha Rao', email: 'asha@example.com', role: 'USER' },
    });
  });

  it('returns a token that proves who the new user is', async () => {
    const response = await register(registration);

    expect(tokens.verify(response.body.token)).toEqual({
      sub: response.body.user.id,
      role: 'USER',
    });
  });

  it('stores the user with a bcrypt hash of the password, not the password', async () => {
    const response = await register(registration);

    const stored = await prisma.user.findUniqueOrThrow({ where: { id: response.body.user.id } });
    expect(stored.passwordHash).not.toContain(registration.password);
    await expect(bcrypt.compare(registration.password, stored.passwordHash)).resolves.toBe(true);
    expect(bcrypt.getRounds(stored.passwordHash)).toBe(config.bcryptSaltRounds);
  });

  it('never returns the password or its hash', async () => {
    const response = await register(registration);

    expectNoPasswordLeak(response, registration.password);
  });

  it('trims the name and normalises the email before storing', async () => {
    const response = await register({
      name: '  Asha Rao  ',
      email: '  ASHA@Example.COM ',
      password: registration.password,
    });

    expect(response.status).toBe(201);
    expect(response.body.user).toMatchObject({ name: 'Asha Rao', email: 'asha@example.com' });
    await expect(prisma.user.count({ where: { email: 'asha@example.com' } })).resolves.toBe(1);
  });
});

describe('POST /api/auth/register: the role cannot be chosen', () => {
  it('creates a USER even when the body says role: "ADMIN"', async () => {
    const response = await register({ ...registration, role: 'ADMIN' });

    expect(response.status).toBe(201);
    expect(response.body.user.role).toBe('USER');
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: response.body.user.id } });
    expect(stored.role).toBe('USER');
    expect(tokens.verify(response.body.token).role).toBe('USER');
  });

  it('ignores other fields a client should not control', async () => {
    const chosenId = '5f1c2f9e-3a77-4a52-9d1e-0c2b7a1d9e11';

    const response = await register({
      ...registration,
      id: chosenId,
      passwordHash: 'attacker-chosen',
      createdAt: '2000-01-01T00:00:00.000Z',
    });

    expect(response.status).toBe(201);
    expect(response.body.user.id).not.toBe(chosenId);
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: response.body.user.id } });
    expect(stored.passwordHash).not.toBe('attacker-chosen');
    expect(stored.createdAt.getFullYear()).toBeGreaterThan(2020);
  });
});

describe('POST /api/auth/register: duplicate email', () => {
  it('answers 409 with a clear message when the email is already registered', async () => {
    await createUser(prisma, { email: registration.email });

    const response = await register(registration);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: 'EMAIL_TAKEN', message: 'An account with this email already exists' },
    });
    await expect(prisma.user.count()).resolves.toBe(1);
    expectNoPasswordLeak(response, registration.password);
  });

  it('treats a different letter case as the same email', async () => {
    await register(registration);

    const response = await register({ ...registration, email: 'ASHA@EXAMPLE.COM' });

    expect(response.status).toBe(409);
    await expect(prisma.user.count()).resolves.toBe(1);
  });

  it('answers 409 for the loser when two requests register the same email at once', async () => {
    const responses = await Promise.all([register(registration), register(registration)]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    const loser = responses.find((response) => response.status === 409);
    expect(loser?.body.error.code).toBe('EMAIL_TAKEN');
    await expect(prisma.user.count()).resolves.toBe(1);
  });
});

describe('POST /api/auth/register: validation', () => {
  it.each([
    ['a name that is too short', { name: 'A' }, 'name'],
    ['a name that is too long', { name: 'a'.repeat(81) }, 'name'],
    ['a missing name', { name: undefined }, 'name'],
    ['an invalid email', { email: 'not-an-email' }, 'email'],
    ['an email longer than 254 characters', { email: `${'a'.repeat(243)}@example.com` }, 'email'],
    ['a password shorter than 8 characters', { password: 'short' }, 'password'],
    ['a password longer than 72 bytes', { password: 'a'.repeat(73) }, 'password'],
    ['a password that is not a string', { password: 12345678 }, 'password'],
  ])('answers 400 with a field detail for %s', async (_label, override, field) => {
    const response = await register({ ...registration, ...override });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toEqual([expect.objectContaining({ path: field })]);
    await expect(prisma.user.count()).resolves.toBe(0);
    expectNoPasswordLeak(response);
  });

  it('lists every invalid field in one response', async () => {
    const response = await register({ name: '', email: 'nope', password: 'x' });

    expect(response.status).toBe(400);
    const paths = response.body.error.details.map((detail: { path: string }) => detail.path);
    expect(paths.sort()).toEqual(['email', 'name', 'password']);
  });

  it('answers 400 when no body is sent', async () => {
    const response = await request(app).post('/api/auth/register');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('answers 400 for malformed JSON', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .set('Content-Type', 'application/json')
      .send('{"name": "Asha",');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_JSON');
  });

  it('does not echo the submitted password in a validation error', async () => {
    const response = await register({
      ...registration,
      email: 'nope',
      password: 'a-unique-secret-xyz',
    });

    expect(response.status).toBe(400);
    expect(response.text).not.toContain('a-unique-secret-xyz');
  });
});
