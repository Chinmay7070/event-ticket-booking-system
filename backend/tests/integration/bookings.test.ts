import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { disconnectPrisma, getPrisma } from '../../src/shared/database/prisma.js';
import { bookingData, createEvent, createUser } from '../helpers/builders.js';
import { resetDatabase } from '../helpers/database.js';
import { bearer } from '../helpers/events-http.js';

const prisma = getPrisma();
const app = createApp();

const UNKNOWN_ID = '0b8f4f43-6f55-4c8e-9a57-2f4f0d9a1c11';
const past = () => new Date(Date.now() - 60_000);

let userId: string;

const book = (eventId: string, body: object, as: string = userId) =>
  request(app)
    .post(`/api/events/${eventId}/book`)
    .set('Authorization', bearer('USER', as))
    .send(body);

const seatsOf = async (eventId: string) =>
  (await prisma.event.findUniqueOrThrow({ where: { id: eventId } })).seatsAvailable;

beforeEach(async () => {
  await resetDatabase(prisma);
  userId = (await createUser(prisma)).id;
});

afterAll(async () => {
  await disconnectPrisma();
});

describe('POST /api/events/:id/book', () => {
  it('answers 201 with the booking and takes the seats', async () => {
    const event = await createEvent(prisma, { ticketPricePaise: 75_000, seatsAvailable: 10 });

    const response = await book(event.id, { tickets: 3 });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: expect.any(String),
      tickets: 3,
      unitPricePaise: 75_000,
      totalPricePaise: 225_000,
      status: 'CONFIRMED',
      bookedAt: expect.any(String),
      cancelledAt: null,
      canCancel: true,
      event: {
        id: event.id,
        code: event.code,
        name: event.name,
        venue: event.venue,
        category: event.category,
        startsAt: event.startsAt.toISOString(),
      },
    });
    await expect(seatsOf(event.id)).resolves.toBe(7);
    const stored = await prisma.booking.findUniqueOrThrow({ where: { id: response.body.id } });
    expect(stored.userId).toBe(userId);
  });

  it('returns a total too large for 32 bits as a plain number', async () => {
    const event = await createEvent(prisma, {
      ticketPricePaise: 10_000_000,
      seatsAvailable: 10_000,
    });

    const response = await book(event.id, { tickets: 10_000 });

    expect(response.status).toBe(201);
    expect(response.body.totalPricePaise).toBe(100_000_000_000);
  });

  it('answers 400 for an invalid ticket count or id, and takes no seats', async () => {
    const event = await createEvent(prisma, { seatsAvailable: 10 });

    for (const body of [{ tickets: 0 }, { tickets: -1 }, { tickets: 1.5 }, { tickets: '2' }, {}]) {
      const response = await book(event.id, body);
      expect(response.status, JSON.stringify(body)).toBe(400);
      expect(response.body.error.details).toEqual([expect.objectContaining({ path: 'tickets' })]);
    }
    expect((await book('42', { tickets: 1 })).status).toBe(400);
    await expect(seatsOf(event.id)).resolves.toBe(10);
  });

  it('answers 404 EVENT_NOT_FOUND for an unknown event', async () => {
    const response = await book(UNKNOWN_ID, { tickets: 1 });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
  });

  it.each([
    ['the event has started', { startsAt: past(), seatsAvailable: 10 }, 1, 'EVENT_ALREADY_STARTED'],
    ['more tickets than seats are asked for', { seatsAvailable: 3 }, 4, 'NOT_ENOUGH_SEATS'],
    ['the event is sold out', { seatsAvailable: 0 }, 1, 'NOT_ENOUGH_SEATS'],
  ])('answers 409 and takes no seats when %s', async (_label, fields, tickets, code) => {
    const event = await createEvent(prisma, fields);

    const response = await book(event.id, { tickets });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe(code);
    if (code === 'NOT_ENOUGH_SEATS') {
      expect(response.body.error.message).toContain(`${fields.seatsAvailable} available`);
    }
    await expect(seatsOf(event.id)).resolves.toBe(fields.seatsAvailable);
    await expect(prisma.booking.count()).resolves.toBe(0);
  });

  it('sells exactly the 5 seats there are to 10 requests arriving at once', async () => {
    const event = await createEvent(prisma, { seatsAvailable: 5 });

    const responses = await Promise.all(
      Array.from({ length: 10 }, () => book(event.id, { tickets: 1 })),
    );

    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([...Array(5).fill(201), ...Array(5).fill(409)]);
    await expect(seatsOf(event.id)).resolves.toBe(0);
    await expect(prisma.booking.count()).resolves.toBe(5);
  });

  it('keeps the price paid when an admin changes the price afterwards', async () => {
    const event = await createEvent(prisma, { ticketPricePaise: 50_000 });
    const booked = await book(event.id, { tickets: 2 });

    await request(app)
      .put(`/api/events/${event.id}`)
      .set('Authorization', bearer('ADMIN'))
      .send({ ticketPricePaise: 90_000 })
      .expect(200);

    const stored = await prisma.booking.findUniqueOrThrow({ where: { id: booked.body.id } });
    expect([stored.unitPricePaise, Number(stored.totalPricePaise)]).toEqual([50_000, 100_000]);
  });

  it('answers 401 for a deleted account and gives the seats back', async () => {
    const event = await createEvent(prisma, { seatsAvailable: 10 });

    const response = await book(event.id, { tickets: 2 }, UNKNOWN_ID);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_TOKEN');
    await expect(seatsOf(event.id)).resolves.toBe(10);
  });
});

describe('GET /api/bookings/me', () => {
  const myBookings = (query: Record<string, string> = {}) =>
    request(app).get('/api/bookings/me').query(query).set('Authorization', bearer('USER', userId));

  /** A booking of `owner` made `minutesAgo`, for an event starting at `startsAt`. */
  async function seedBooking(owner: string, minutesAgo: number, startsAt?: Date) {
    const event = await createEvent(prisma, startsAt ? { startsAt } : {});
    return prisma.booking.create({
      data: bookingData(owner, event.id, {
        bookedAt: new Date(Date.now() - minutesAgo * 60_000),
      }),
    });
  }

  it("returns only the caller's bookings, newest first, with canCancel", async () => {
    const older = await seedBooking(userId, 60, past());
    const newer = await seedBooking(userId, 5);
    await seedBooking((await createUser(prisma)).id, 1);

    const response = await myBookings();

    expect(response.status).toBe(200);
    expect(response.body.pagination).toEqual({ page: 1, pageSize: 20, total: 2, totalPages: 1 });
    expect(
      response.body.bookings.map((b: { id: string; canCancel: boolean }) => [b.id, b.canCancel]),
    ).toEqual([
      [newer.id, true],
      [older.id, false],
    ]);
    expect(Object.keys(response.body.bookings[0]).sort()).toEqual(
      [
        'bookedAt',
        'canCancel',
        'cancelledAt',
        'event',
        'id',
        'status',
        'tickets',
        'totalPricePaise',
        'unitPricePaise',
      ].sort(),
    );
    expect(response.body.bookings[0].totalPricePaise).toBe(100_000);
  });

  it('returns one page at a time', async () => {
    const oldest = await seedBooking(userId, 30);
    await seedBooking(userId, 20);
    await seedBooking(userId, 10);

    const response = await myBookings({ page: '2', pageSize: '2' });

    expect(response.body.bookings.map((b: { id: string }) => b.id)).toEqual([oldest.id]);
    expect(response.body.pagination).toEqual({ page: 2, pageSize: 2, total: 3, totalPages: 2 });
  });
});

describe('POST /api/bookings/:id/cancel', () => {
  const cancel = (bookingId: string, as: string = userId, role: 'USER' | 'ADMIN' = 'USER') =>
    request(app).post(`/api/bookings/${bookingId}/cancel`).set('Authorization', bearer(role, as));

  /** A booking of 2 tickets by the current user, on an event with 8 seats left. */
  async function seedBooking(eventFields: { startsAt?: Date } = {}) {
    const event = await createEvent(prisma, { seatsAvailable: 8, ...eventFields });
    const booking = await prisma.booking.create({ data: bookingData(userId, event.id) });
    return { event, booking };
  }

  const stored = (id: string) => prisma.booking.findUniqueOrThrow({ where: { id } });

  it('answers 200 with the cancelled booking and returns the seats', async () => {
    const { event, booking } = await seedBooking();

    const response = await cancel(booking.id);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      id: booking.id,
      status: 'CANCELLED',
      cancelledAt: expect.any(String),
      canCancel: false,
      totalPricePaise: 100_000,
      event: { id: event.id },
    });
    await expect(seatsOf(event.id)).resolves.toBe(10);
    await expect(stored(booking.id)).resolves.toMatchObject({ status: 'CANCELLED' });
  });

  it("hides another user's booking, even from an admin, as if it did not exist", async () => {
    const { event, booking } = await seedBooking();
    const stranger = (await createUser(prisma)).id;

    const asUser = await cancel(booking.id, stranger);
    const asAdmin = await cancel(booking.id, stranger, 'ADMIN');
    const unknown = await cancel(UNKNOWN_ID);

    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('BOOKING_NOT_FOUND');
    for (const response of [asUser, asAdmin]) {
      expect(response.status).toBe(404);
      expect(response.body).toEqual(unknown.body);
    }
    await expect(stored(booking.id)).resolves.toEqual(booking);
    await expect(seatsOf(event.id)).resolves.toBe(8);
  });

  it('answers 409 EVENT_ALREADY_STARTED and changes nothing', async () => {
    const { event, booking } = await seedBooking({ startsAt: past() });

    const response = await cancel(booking.id);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_ALREADY_STARTED');
    await expect(stored(booking.id)).resolves.toEqual(booking);
    await expect(seatsOf(event.id)).resolves.toBe(8);
  });

  it('answers 409 BOOKING_ALREADY_CANCELLED and returns no seats a second time', async () => {
    const { event, booking } = await seedBooking();
    await cancel(booking.id).expect(200);

    const response = await cancel(booking.id);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('BOOKING_ALREADY_CANCELLED');
    await expect(seatsOf(event.id)).resolves.toBe(10);
  });

  it('returns the seats exactly once when two cancels arrive at once', async () => {
    const { event, booking } = await seedBooking();

    const responses = await Promise.all([cancel(booking.id), cancel(booking.id)]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    await expect(seatsOf(event.id)).resolves.toBe(10);
  });

  it('answers 400 for a malformed id', async () => {
    expect((await cancel('42')).status).toBe(400);
  });
});

describe('bookings access control', () => {
  it.each([
    ['post', `/api/events/${UNKNOWN_ID}/book`],
    ['get', '/api/bookings/me'],
    ['post', `/api/bookings/${UNKNOWN_ID}/cancel`],
  ] as const)('%s %s answers 401 without a token', async (method, path) => {
    const response = await request(app)[method](path).send({ tickets: 1 });

    expect(response.status).toBe(401);
  });
});
