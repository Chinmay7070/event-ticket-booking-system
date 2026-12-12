import type { Prisma, PrismaClient } from '../../src/generated/prisma/client.js';

let counter = 0;
const nextNumber = () => ++counter;

/** Valid user fields with a unique email. Override only what the test cares about. */
export function userData(
  overrides: Partial<Prisma.UserUncheckedCreateInput> = {},
): Prisma.UserUncheckedCreateInput {
  return {
    name: 'Test User',
    email: `user${nextNumber()}@example.com`,
    passwordHash: 'not-a-real-hash',
    ...overrides,
  };
}

/** Valid event fields with a unique code, a future date and 100 seats. */
export function eventData(
  overrides: Partial<Prisma.EventUncheckedCreateInput> = {},
): Prisma.EventUncheckedCreateInput {
  return {
    code: `EVT-${nextNumber()}`,
    name: 'Test Event',
    venue: 'Test Arena',
    category: 'CONCERT',
    startsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    ticketPricePaise: 50_000,
    seatsAvailable: 100,
    ...overrides,
  };
}

/** Valid booking fields: 2 tickets at 500.00, total consistent with the unit price. */
export function bookingData(
  userId: string,
  eventId: string,
  overrides: Partial<Prisma.BookingUncheckedCreateInput> = {},
): Prisma.BookingUncheckedCreateInput {
  return {
    userId,
    eventId,
    tickets: 2,
    unitPricePaise: 50_000,
    totalPricePaise: 100_000,
    ...overrides,
  };
}

export function createUser(
  prisma: PrismaClient,
  overrides: Partial<Prisma.UserUncheckedCreateInput> = {},
) {
  return prisma.user.create({ data: userData(overrides) });
}

export function createEvent(
  prisma: PrismaClient,
  overrides: Partial<Prisma.EventUncheckedCreateInput> = {},
) {
  return prisma.event.create({ data: eventData(overrides) });
}
