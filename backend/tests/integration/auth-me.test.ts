import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { getConfig } from '../../src/config/env.js';
import type { Role } from '../../src/modules/auth/auth.types.js';
import { createTokenService } from '../../src/modules/auth/token-service.js';
import { disconnectPrisma, getPrisma } from '../../src/shared/database/prisma.js';
import { expectNoPasswordLeak } from '../helpers/auth-assertions.js';
import { createUser } from '../helpers/builders.js';
import { resetDatabase } from '../helpers/database.js';

const prisma = getPrisma();
const app = createApp();
const config = getConfig();
const tokens = createTokenService({ secret: config.jwtSecret, expiresIn: config.jwtExpiresIn });

const me = (authorization?: string) => {
  const call = request(app).get('/api/auth/me');
  return authorization === undefined ? call : call.set('Authorization', authorization);
};

const tokenFor = (sub: string, role: Role = 'USER') => tokens.sign({ sub, role });

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterAll(async () => {
  await disconnectPrisma();
});

describe('GET /api/auth/me', () => {
  it('answers 200 with the current user in the public shape', async () => {
    const user = await createUser(prisma, { name: 'Asha Rao', email: 'asha@example.com' });

    const response = await me(`Bearer ${tokenFor(user.id)}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      user: { id: user.id, name: 'Asha Rao', email: 'asha@example.com', role: 'USER' },
    });
  });

  it('never returns the password hash', async () => {
    const user = await createUser(prisma);

    const response = await me(`Bearer ${tokenFor(user.id)}`);

    expectNoPasswordLeak(response);
  });

  it('loads the role from the database, not from the token', async () => {
    const user = await createUser(prisma, { role: 'ADMIN' });

    // An old token that still says USER, issued before the user was promoted.
    const response = await me(`Bearer ${tokenFor(user.id, 'USER')}`);

    expect(response.status).toBe(200);
    expect(response.body.user.role).toBe('ADMIN');
  });
});

describe('GET /api/auth/me: not authenticated', () => {
  const unauthorized = (response: request.Response) => {
    expect(response.status).toBe(401);
    expect(response.body.error).toEqual({
      code: expect.any(String),
      message: expect.any(String),
    });
    expectNoPasswordLeak(response);
  };

  it('answers 401 without an Authorization header', async () => {
    unauthorized(await me());
  });

  it.each([
    ['the wrong scheme', 'Basic dXNlcjpwYXNz'],
    ['no token', 'Bearer'],
    ['a token that is not a JWT', 'Bearer not-a-jwt'],
  ])('answers 401 for %s', async (_label, header) => {
    unauthorized(await me(header));
  });

  it('answers 401 for an expired token', async () => {
    const user = await createUser(prisma);
    const expired = jwt.sign({ role: 'USER' }, config.jwtSecret, {
      algorithm: 'HS256',
      subject: user.id,
      expiresIn: -60,
    });

    unauthorized(await me(`Bearer ${expired}`));
  });

  it('answers 401 for a token signed with another secret', async () => {
    const user = await createUser(prisma);
    const forged = jwt.sign({ role: 'ADMIN' }, 'some-other-secret-0123456789-0123456789', {
      algorithm: 'HS256',
      subject: user.id,
      expiresIn: '1h',
    });

    unauthorized(await me(`Bearer ${forged}`));
  });

  it('answers 401 when the token is valid but the user no longer exists', async () => {
    const user = await createUser(prisma);
    const token = tokenFor(user.id);
    await prisma.user.delete({ where: { id: user.id } });

    const response = await me(`Bearer ${token}`);

    unauthorized(response);
    expect(response.body.error.code).toBe('INVALID_TOKEN');
  });

  it('answers 401, not 500, when the token subject is not a UUID', async () => {
    unauthorized(await me(`Bearer ${tokenFor('not-a-uuid')}`));
  });
});
