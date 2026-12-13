import type { Booking } from '../features/bookings/types';
import type { TicketEvent } from '../features/events/types';

export const TOKEN_KEY = 'marquee.token';

export const USER = {
  id: 'fef71b65-f956-4526-9f93-21659e42d99c',
  name: 'Asha Rao',
  email: 'asha@example.com',
  role: 'USER' as const,
};

export const ADMIN = { ...USER, name: 'Ravi Admin', role: 'ADMIN' as const };

/** An upcoming event with seats. 14:00 UTC is 7:30 pm in the tests' time zone. */
export const anEvent = (overrides: Partial<TicketEvent> = {}): TicketEvent => ({
  id: '56d2e29e-643c-4c83-b954-6720c959ae6f',
  code: 'ROCK-2027',
  name: 'Rock Night',
  venue: 'City Arena',
  category: 'CONCERT',
  startsAt: '2099-03-01T14:00:00.000Z',
  ticketPricePaise: 150_000,
  seatsAvailable: 200,
  createdAt: '2026-12-13T09:00:00.000Z',
  updatedAt: '2026-12-13T09:00:00.000Z',
  ...overrides,
});

/** A confirmed booking of two tickets that can still be cancelled. */
export const aBooking = (overrides: Partial<Booking> = {}): Booking => ({
  id: '8eb4be8c-088d-4bab-b72b-70b4331c3178',
  tickets: 2,
  unitPricePaise: 150_000,
  totalPricePaise: 300_000,
  status: 'CONFIRMED',
  bookedAt: '2026-12-13T09:00:00.000Z',
  cancelledAt: null,
  event: {
    id: '56d2e29e-643c-4c83-b954-6720c959ae6f',
    code: 'ROCK-2027',
    name: 'Rock Night',
    venue: 'City Arena',
    category: 'CONCERT',
    startsAt: '2099-03-01T14:00:00.000Z',
  },
  canCancel: true,
  ...overrides,
});
