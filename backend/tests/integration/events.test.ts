import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { getConfig } from '../../src/config/env.js';
import type { Role } from '../../src/modules/auth/auth.types.js';
import { createTokenService } from '../../src/modules/auth/token-service.js';
import { disconnectPrisma, getPrisma } from '../../src/shared/database/prisma.js';
import { resetDatabase } from '../helpers/database.js';

const prisma = getPrisma();
const app = createApp();
const config = getConfig();
const tokens = createTokenService({ secret: config.jwtSecret, expiresIn: config.jwtExpiresIn });

/** authenticate() reads the role from the token, so no user row is needed here. */
const bearer = (role: Role) =>
  `Bearer ${tokens.sign({ sub: '5f1c2f9e-3a77-4a52-9d1e-0c2b7a1d9e11', role })}`;

const DAY_MS = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number) => new Date(Date.now() + days * DAY_MS).toISOString();

const newEvent = () => ({
  code: 'ROCK-2027',
  name: 'Rock Night',
  venue: 'City Arena',
  category: 'CONCERT',
  startsAt: daysFromNow(30),
  ticketPricePaise: 150_000,
  seatsAvailable: 200,
});

const createAsAdmin = (body: object) =>
  request(app).post('/api/events').set('Authorization', bearer('ADMIN')).send(body);

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterAll(async () => {
  await disconnectPrisma();
});

describe('POST /api/events', () => {
  it('answers 201 with the stored event, dates as ISO strings', async () => {
    const body = newEvent();

    const response = await createAsAdmin({ ...body, code: 'rock-2027', category: 'concert' });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      ...body,
      id: expect.any(String),
      createdAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*Z$/),
      updatedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*Z$/),
    });
    const stored = await prisma.event.findUniqueOrThrow({ where: { id: response.body.id } });
    expect(stored.code).toBe('ROCK-2027');
  });

  it('answers 401 without a token and stores nothing', async () => {
    const response = await request(app).post('/api/events').send(newEvent());

    expect(response.status).toBe(401);
    await expect(prisma.event.count()).resolves.toBe(0);
  });

  it('answers 403 for a user who is not an admin and stores nothing', async () => {
    const response = await request(app)
      .post('/api/events')
      .set('Authorization', bearer('USER'))
      .send(newEvent());

    expect(response.status).toBe(403);
    await expect(prisma.event.count()).resolves.toBe(0);
  });

  it('answers 400 with field details for invalid input', async () => {
    const response = await createAsAdmin({ ...newEvent(), seatsAvailable: -1 });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toEqual([
      expect.objectContaining({ path: 'seatsAvailable' }),
    ]);
  });

  it('answers 400 for a start time in the past', async () => {
    const response = await createAsAdmin({ ...newEvent(), startsAt: daysFromNow(-1) });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([expect.objectContaining({ path: 'startsAt' })]);
    await expect(prisma.event.count()).resolves.toBe(0);
  });

  it('answers 409 EVENT_CODE_TAKEN for a code already used, in any letter case', async () => {
    await createAsAdmin(newEvent());

    const response = await createAsAdmin({ ...newEvent(), code: 'Rock-2027' });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: 'EVENT_CODE_TAKEN', message: 'An event with this code already exists' },
    });
    await expect(prisma.event.count()).resolves.toBe(1);
  });
});
