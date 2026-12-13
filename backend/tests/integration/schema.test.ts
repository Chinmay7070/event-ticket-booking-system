import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { disconnectPrisma, getPrisma } from '../../src/shared/database/prisma.js';
import { bookingData, createEvent, createUser, eventData, userData } from '../helpers/builders.js';
import { resetDatabase } from '../helpers/database.js';
import { captureError, SqlState, sqlStateOf } from '../helpers/db-errors.js';

const prisma = getPrisma();

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterAll(async () => {
  await disconnectPrisma();
});

describe('table layout', () => {
  it('uses snake_case table names', async () => {
    const rows = await prisma.$queryRaw<{ tablename: string }[]>`
      SELECT tablename FROM pg_tables
      WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
      ORDER BY tablename`;

    expect(rows.map((row) => row.tablename)).toEqual(['bookings', 'events', 'users']);
  });

  it('uses uuid ids and timestamptz for every timestamp', async () => {
    const rows = await prisma.$queryRaw<
      { table_name: string; column_name: string; data_type: string }[]
    >`
      SELECT table_name, column_name, data_type FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name IN ('users', 'events', 'bookings')`;
    const typeOf = (table: string, column: string) =>
      rows.find((row) => row.table_name === table && row.column_name === column)?.data_type;

    for (const table of ['users', 'events', 'bookings']) {
      expect(typeOf(table, 'id')).toBe('uuid');
    }
    const timestampColumns = [
      ['users', 'created_at'],
      ['users', 'updated_at'],
      ['events', 'starts_at'],
      ['events', 'created_at'],
      ['events', 'updated_at'],
      ['bookings', 'booked_at'],
      ['bookings', 'cancelled_at'],
    ] as const;
    for (const [table, column] of timestampColumns) {
      expect(typeOf(table, column), `${table}.${column}`).toBe('timestamp with time zone');
    }
  });

  it('indexes the columns the queries will filter on', async () => {
    const rows = await prisma.$queryRaw<{ tablename: string; indexdef: string }[]>`
      SELECT tablename, indexdef FROM pg_indexes WHERE schemaname = 'public'`;
    const isIndexed = (table: string, column: string) =>
      rows.some((row) => row.tablename === table && row.indexdef.includes(`(${column})`));

    expect(isIndexed('events', 'starts_at')).toBe(true);
    expect(isIndexed('events', 'category')).toBe(true);
    expect(isIndexed('bookings', 'user_id')).toBe(true);
    expect(isIndexed('bookings', 'event_id')).toBe(true);
  });
});

describe('User', () => {
  it('defaults to the USER role and gets an id and timestamps', async () => {
    const user = await createUser(prisma);

    expect(user.role).toBe('USER');
    expect(user.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(user.createdAt).toBeInstanceOf(Date);
    expect(user.updatedAt).toBeInstanceOf(Date);
  });

  it('rejects a duplicate email', async () => {
    await createUser(prisma, { email: 'jane@example.com' });

    const error = await captureError(() =>
      prisma.user.create({ data: userData({ email: 'jane@example.com' }) }),
    );

    expect(sqlStateOf(error)).toBe(SqlState.UNIQUE_VIOLATION);
  });

  it('accepts a different email', async () => {
    await createUser(prisma, { email: 'jane@example.com' });

    await expect(createUser(prisma, { email: 'john@example.com' })).resolves.toBeDefined();
  });
});

describe('Event', () => {
  it('stores the price as integer paise and accepts every category', async () => {
    for (const category of ['CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE'] as const) {
      const event = await createEvent(prisma, { category, ticketPricePaise: 149_999 });
      expect(event.category).toBe(category);
      expect(event.ticketPricePaise).toBe(149_999);
    }
  });

  it('rejects a duplicate event code', async () => {
    await createEvent(prisma, { code: 'ROCK-2026' });

    const error = await captureError(() =>
      prisma.event.create({ data: eventData({ code: 'ROCK-2026' }) }),
    );

    expect(sqlStateOf(error)).toBe(SqlState.UNIQUE_VIOLATION);
  });

  it('rejects negative seats', async () => {
    const error = await captureError(() =>
      prisma.event.create({ data: eventData({ seatsAvailable: -1 }) }),
    );

    expect(sqlStateOf(error)).toBe(SqlState.CHECK_VIOLATION);
  });

  it('accepts zero seats, which is a sold-out event', async () => {
    await expect(createEvent(prisma, { seatsAvailable: 0 })).resolves.toBeDefined();
  });

  it('refuses to take more seats than are left (last defence against overbooking)', async () => {
    const event = await createEvent(prisma, { seatsAvailable: 3 });

    const error = await captureError(() =>
      prisma.event.update({
        where: { id: event.id },
        data: { seatsAvailable: { decrement: 5 } },
      }),
    );

    expect(sqlStateOf(error)).toBe(SqlState.CHECK_VIOLATION);
    const unchanged = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(unchanged.seatsAvailable).toBe(3);
  });

  it('rejects a negative ticket price but allows a free event', async () => {
    const error = await captureError(() =>
      prisma.event.create({ data: eventData({ ticketPricePaise: -1 }) }),
    );

    expect(sqlStateOf(error)).toBe(SqlState.CHECK_VIOLATION);
    await expect(createEvent(prisma, { ticketPricePaise: 0 })).resolves.toBeDefined();
  });
});

describe('Booking', () => {
  it('defaults to CONFIRMED, gets a booking time and has no cancellation time', async () => {
    const user = await createUser(prisma);
    const event = await createEvent(prisma);

    const booking = await prisma.booking.create({ data: bookingData(user.id, event.id) });

    expect(booking.status).toBe('CONFIRMED');
    expect(booking.bookedAt).toBeInstanceOf(Date);
    expect(booking.cancelledAt).toBeNull();
    expect(booking.tickets).toBe(2);
    expect(booking.unitPricePaise).toBe(50_000);
    expect(booking.totalPricePaise).toBe(100_000n);
  });

  it('can be marked CANCELLED with a cancellation time', async () => {
    const user = await createUser(prisma);
    const event = await createEvent(prisma);
    const booking = await prisma.booking.create({ data: bookingData(user.id, event.id) });

    const cancelled = await prisma.booking.update({
      where: { id: booking.id },
      data: { status: 'CANCELLED', cancelledAt: new Date() },
    });

    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.cancelledAt).toBeInstanceOf(Date);
  });

  it.each([0, -1])('rejects %i tickets', async (tickets) => {
    const user = await createUser(prisma);
    const event = await createEvent(prisma);

    // The total matches unit price x tickets, so only the ticket count is wrong.
    const error = await captureError(() =>
      prisma.booking.create({
        data: bookingData(user.id, event.id, { tickets, totalPricePaise: 50_000 * tickets }),
      }),
    );

    expect(sqlStateOf(error)).toBe(SqlState.CHECK_VIOLATION);
  });

  it('rejects a total that is not unit price x tickets', async () => {
    const user = await createUser(prisma);
    const event = await createEvent(prisma);

    const error = await captureError(() =>
      prisma.booking.create({
        data: bookingData(user.id, event.id, { tickets: 2, totalPricePaise: 90_000 }),
      }),
    );

    expect(sqlStateOf(error)).toBe(SqlState.CHECK_VIOLATION);
  });

  it('rejects a negative unit price', async () => {
    const user = await createUser(prisma);
    const event = await createEvent(prisma);

    const error = await captureError(() =>
      prisma.booking.create({
        data: bookingData(user.id, event.id, {
          tickets: 1,
          unitPricePaise: -100,
          totalPricePaise: -100,
        }),
      }),
    );

    expect(sqlStateOf(error)).toBe(SqlState.CHECK_VIOLATION);
  });

  it('keeps the price paid even if the event price changes later', async () => {
    const user = await createUser(prisma);
    const event = await createEvent(prisma, { ticketPricePaise: 50_000 });
    const booking = await prisma.booking.create({ data: bookingData(user.id, event.id) });

    await prisma.event.update({ where: { id: event.id }, data: { ticketPricePaise: 99_900 } });

    const stored = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(stored.unitPricePaise).toBe(50_000);
    expect(stored.totalPricePaise).toBe(100_000n);
  });

  it('rejects a booking for an event or user that does not exist', async () => {
    const user = await createUser(prisma);
    const missingId = '00000000-0000-4000-8000-000000000000';

    const error = await captureError(() =>
      prisma.booking.create({ data: bookingData(user.id, missingId) }),
    );

    expect(sqlStateOf(error)).toBe(SqlState.FOREIGN_KEY_VIOLATION);
  });

  describe('history protection (onDelete: Restrict)', () => {
    it('refuses to delete an event that has a booking', async () => {
      const user = await createUser(prisma);
      const event = await createEvent(prisma);
      await prisma.booking.create({ data: bookingData(user.id, event.id) });

      const error = await captureError(() => prisma.event.delete({ where: { id: event.id } }));

      expect(sqlStateOf(error)).toBe(SqlState.FOREIGN_KEY_VIOLATION);
      await expect(prisma.event.count({ where: { id: event.id } })).resolves.toBe(1);
    });

    it('refuses to delete a user who has a booking', async () => {
      const user = await createUser(prisma);
      const event = await createEvent(prisma);
      await prisma.booking.create({ data: bookingData(user.id, event.id) });

      const error = await captureError(() => prisma.user.delete({ where: { id: user.id } }));

      expect(sqlStateOf(error)).toBe(SqlState.FOREIGN_KEY_VIOLATION);
    });

    it('deletes an event that has no bookings', async () => {
      const event = await createEvent(prisma);

      await prisma.event.delete({ where: { id: event.id } });

      await expect(prisma.event.count({ where: { id: event.id } })).resolves.toBe(0);
    });
  });
});

describe('booking totals', () => {
  it('stores the largest total the API limits allow: 10,000 tickets at 10,000,000 paise', async () => {
    const user = await createUser(prisma);
    const event = await createEvent(prisma);
    const data = bookingData(user.id, event.id, {
      tickets: 10_000,
      unitPricePaise: 10_000_000,
      totalPricePaise: 100_000_000_000,
    });

    const booking = await prisma.booking.create({ data });

    expect(Number(booking.totalPricePaise)).toBe(100_000_000_000);
  });

  it('still refuses a large total that does not match price times tickets', async () => {
    const user = await createUser(prisma);
    const event = await createEvent(prisma);
    const data = bookingData(user.id, event.id, {
      tickets: 10_000,
      unitPricePaise: 10_000_000,
      totalPricePaise: 99_999_999_999,
    });

    const error = await captureError(() => prisma.booking.create({ data }));

    expect(sqlStateOf(error)).toBe(SqlState.CHECK_VIOLATION);
  });
});
