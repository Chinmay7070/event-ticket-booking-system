import { vi } from 'vitest';
import type {
  BookingRecord,
  BookingRepository,
} from '../../src/modules/bookings/booking.repository.js';

export const NOW = new Date('2027-01-15T12:00:00.000Z');
export const fixedClock = { now: () => NOW };

/** A confirmed booking of 2 tickets for an event that has not started. */
export function bookingRecord(
  overrides: Partial<BookingRecord> = {},
  startsAt: Date = new Date('2027-03-01T14:00:00.000Z'),
): BookingRecord {
  return {
    id: 'booking-1',
    tickets: 2,
    unitPricePaise: 50_000,
    totalPricePaise: 100_000,
    status: 'CONFIRMED',
    bookedAt: NOW,
    cancelledAt: null,
    event: {
      id: 'event-1',
      code: 'ROCK-2027',
      name: 'Rock Night',
      venue: 'City Arena',
      category: 'CONCERT',
      startsAt,
    },
    ...overrides,
  };
}

/** A repository whose methods succeed unless a test overrides them. */
export function createFakeBookingRepository(): BookingRepository {
  return {
    book: vi.fn(async () => ({ booking: bookingRecord() })),
    listForUser: vi.fn(async () => ({ bookings: [bookingRecord()], total: 1 })),
    cancel: vi.fn(async () => ({
      booking: bookingRecord({ status: 'CANCELLED', cancelledAt: NOW }),
    })),
  };
}
