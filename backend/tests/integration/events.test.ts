import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { getConfig } from '../../src/config/env.js';
import type { Role } from '../../src/modules/auth/auth.types.js';
import { createTokenService } from '../../src/modules/auth/token-service.js';
import { disconnectPrisma, getPrisma } from '../../src/shared/database/prisma.js';
import { bookingData, createEvent, createUser } from '../helpers/builders.js';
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

const UNKNOWN_ID = '0b8f4f43-6f55-4c8e-9a57-2f4f0d9a1c11';

const asAdmin = (method: 'put' | 'delete' | 'post', path: string) =>
  request(app)[method](path).set('Authorization', bearer('ADMIN'));

describe('PUT /api/events/:id', () => {
  const update = (id: string, body: object) => asAdmin('put', `/api/events/${id}`).send(body);

  it('changes only the fields sent and answers 200 with the event', async () => {
    const event = await createEvent(prisma);

    const response = await update(event.id, { name: 'Renamed', category: 'sports' });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      id: event.id,
      code: event.code,
      name: 'Renamed',
      category: 'SPORTS',
      seatsAvailable: event.seatsAvailable,
    });
    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.name).toBe('Renamed');
    expect(stored.updatedAt.getTime()).toBeGreaterThan(event.updatedAt.getTime());
  });

  it('does not change what existing bookings paid when the price changes', async () => {
    const event = await createEvent(prisma);
    const user = await createUser(prisma);
    const booking = await prisma.booking.create({ data: bookingData(user.id, event.id) });

    const response = await update(event.id, { ticketPricePaise: 99_000 });

    expect(response.status).toBe(200);
    await expect(prisma.booking.findUnique({ where: { id: booking.id } })).resolves.toEqual(
      booking,
    );
  });

  it('answers 409 EVENT_CODE_TAKEN for the code of another event', async () => {
    const other = await createEvent(prisma);
    const event = await createEvent(prisma);

    const response = await update(event.id, { code: other.code.toLowerCase() });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_CODE_TAKEN');
  });

  it('answers 409 EVENT_ALREADY_STARTED and will not reopen a finished event', async () => {
    const event = await createEvent(prisma, { startsAt: new Date(Date.now() - 60_000) });

    const response = await update(event.id, { startsAt: daysFromNow(10) });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_ALREADY_STARTED');
    await expect(prisma.event.findUnique({ where: { id: event.id } })).resolves.toEqual(event);
  });

  it('answers 404 for an unknown id', async () => {
    const response = await update(UNKNOWN_ID, { name: 'Renamed' });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
  });

  it('answers 400 for a malformed id or a body that tries to set seats', async () => {
    const event = await createEvent(prisma);

    const badId = await update('42', { name: 'Renamed' });
    const seats = await update(event.id, { seatsAvailable: 1 });

    expect(badId.status).toBe(400);
    expect(seats.status).toBe(400);
    expect(seats.body.error.details).toEqual([expect.objectContaining({ path: 'seatsAvailable' })]);
  });
});

describe('DELETE /api/events/:id', () => {
  const remove = (id: string) => asAdmin('delete', `/api/events/${id}`);

  it('answers 204 with no body and removes the event', async () => {
    const event = await createEvent(prisma);

    const response = await remove(event.id);

    expect(response.status).toBe(204);
    expect(response.text).toBe('');
    await expect(prisma.event.count()).resolves.toBe(0);
  });

  it('answers 409 EVENT_HAS_BOOKINGS, even if the only booking was cancelled', async () => {
    const event = await createEvent(prisma);
    const user = await createUser(prisma);
    await prisma.booking.create({
      data: bookingData(user.id, event.id, { status: 'CANCELLED', cancelledAt: new Date() }),
    });

    const response = await remove(event.id);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: 'EVENT_HAS_BOOKINGS',
        message: 'This event has bookings, so it cannot be deleted',
      },
    });
    await expect(prisma.event.count()).resolves.toBe(1);
  });

  it('answers 404 for an unknown id and 400 for a malformed one', async () => {
    const unknown = await remove(UNKNOWN_ID);
    const malformed = await remove('42');

    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('EVENT_NOT_FOUND');
    expect(malformed.status).toBe(400);
  });
});

describe('POST /api/events/:id/add-seats', () => {
  const addSeats = (id: string, body: object) =>
    asAdmin('post', `/api/events/${id}/add-seats`).send(body);

  it('answers 200 with the event and the new seat count', async () => {
    const event = await createEvent(prisma, { seatsAvailable: 10 });

    const response = await addSeats(event.id, { seats: 50 });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ id: event.id, seatsAvailable: 60 });
  });

  it('loses no seats when several requests arrive at once', async () => {
    const event = await createEvent(prisma, { seatsAvailable: 0 });

    const responses = await Promise.all(
      Array.from({ length: 10 }, () => addSeats(event.id, { seats: 3 })),
    );

    expect(responses.map((response) => response.status)).toEqual(Array(10).fill(200));
    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.seatsAvailable).toBe(30);
  });

  it('answers 409 EVENT_ALREADY_STARTED and leaves the count alone', async () => {
    const event = await createEvent(prisma, {
      startsAt: new Date(Date.now() - 60_000),
      seatsAvailable: 10,
    });

    const response = await addSeats(event.id, { seats: 5 });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_ALREADY_STARTED');
    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.seatsAvailable).toBe(10);
  });

  it('answers 404 for an unknown id and 400 for an invalid number of seats', async () => {
    const event = await createEvent(prisma);

    const unknown = await addSeats(UNKNOWN_ID, { seats: 5 });
    const invalid = await addSeats(event.id, { seats: 0 });

    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('EVENT_NOT_FOUND');
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.details).toEqual([expect.objectContaining({ path: 'seats' })]);
  });
});
