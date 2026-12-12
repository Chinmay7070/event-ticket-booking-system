import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { getConfig } from '../../src/config/env.js';
import { disconnectPrisma, getPrisma } from '../../src/shared/database/prisma.js';
import { resetDatabase } from '../helpers/database.js';

const prisma = getPrisma();

// Fake credentials that exist only in this test file.
const credentials = { email: 'asha@example.com', password: 'pass-word-123' };
const registration = { name: 'Asha Rao', ...credentials };

const RATE_LIMITED = {
  error: { code: 'RATE_LIMITED', message: 'Too many requests, please try again later' },
};

/** An app with a small limit: the test config normally sets it so high that it never triggers. */
function appWithLimit(limit: number, windowMs = 60_000) {
  return createApp({
    config: { ...getConfig(), authRateLimitMax: limit, authRateLimitWindowMs: windowMs },
  });
}

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterAll(async () => {
  await disconnectPrisma();
});

describe('rate limiting on the auth routes', () => {
  it('lets requests through up to the limit and answers 429 to the next one', async () => {
    const app = appWithLimit(2);

    const first = await request(app).post('/api/auth/login').send(credentials);
    const second = await request(app).post('/api/auth/login').send(credentials);
    const third = await request(app).post('/api/auth/login').send(credentials);

    expect(first.status).toBe(401);
    expect(second.status).toBe(401);
    expect(third.status).toBe(429);
    expect(third.body).toEqual(RATE_LIMITED);
  });

  it('answers 429 in the standard error format with JSON and the security headers', async () => {
    const app = appWithLimit(1);
    await request(app).post('/api/auth/login').send(credentials);

    const response = await request(app).post('/api/auth/login').send(credentials);

    expect(response.status).toBe(429);
    expect(response.headers['content-type']).toMatch(/application\/json/);
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.body).toEqual(RATE_LIMITED);
  });

  it('tells the client how long to wait, using the configured window', async () => {
    const app = appWithLimit(1, 60_000);
    await request(app).post('/api/auth/login').send(credentials);

    const response = await request(app).post('/api/auth/login').send(credentials);

    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
    expect(Number(response.headers['retry-after'])).toBeLessThanOrEqual(60);
    expect(response.headers['ratelimit-policy']).toContain('w=60');
  });

  it('limits register as well as login', async () => {
    const app = appWithLimit(1);
    await request(app).post('/api/auth/register').send(registration);

    const response = await request(app)
      .post('/api/auth/register')
      .send({ ...registration, email: 'other@example.com' });

    expect(response.status).toBe(429);
    expect(response.body).toEqual(RATE_LIMITED);
    await expect(prisma.user.count()).resolves.toBe(1);
  });

  it('counts register and login together, per client', async () => {
    const app = appWithLimit(2);

    const register = await request(app).post('/api/auth/register').send(registration);
    const login = await request(app).post('/api/auth/login').send(credentials);
    const blocked = await request(app).post('/api/auth/login').send(credentials);

    expect(register.status).toBe(201);
    expect(login.status).toBe(200);
    expect(blocked.status).toBe(429);
  });

  it('counts invalid requests too, so a flood of bad bodies is also limited', async () => {
    const app = appWithLimit(2);

    const first = await request(app).post('/api/auth/login').send({});
    const second = await request(app).post('/api/auth/login').send({});
    const third = await request(app).post('/api/auth/login').send({});

    expect([first.status, second.status, third.status]).toEqual([400, 400, 429]);
  });

  it('does not limit GET /api/auth/me or the rest of the API', async () => {
    const app = appWithLimit(1);
    await request(app).post('/api/auth/login').send(credentials);
    await request(app).post('/api/auth/login').send(credentials); // now over the limit

    const me = await request(app).get('/api/auth/me');
    const health = await request(app).get('/api/health');

    expect(me.status).toBe(401);
    expect(health.status).toBe(200);
  });

  it('keeps separate counters for separate app instances', async () => {
    const busy = appWithLimit(1);
    await request(busy).post('/api/auth/login').send(credentials);
    await request(busy).post('/api/auth/login').send(credentials);

    const fresh = await request(appWithLimit(1)).post('/api/auth/login').send(credentials);

    expect(fresh.status).toBe(401);
  });

  it('does not interfere with normal use under the test configuration', async () => {
    const app = createApp();

    const statuses: number[] = [];
    for (let i = 0; i < 15; i++) {
      statuses.push((await request(app).post('/api/auth/login').send(credentials)).status);
    }

    expect(new Set(statuses)).toEqual(new Set([401]));
  });
});
