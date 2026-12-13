import { AppError } from '../../shared/errors/app-error.js';
import type { Clock } from '../../shared/utils/clock.js';
import { invalidToken } from '../auth/auth.errors.js';
import { eventAlreadyStarted, eventNotFound } from '../events/event.errors.js';
import { UnknownUserError } from './booking.repository.js';
import type { BookingRecord, BookingRepository } from './booking.repository.js';

/** A booking as the API returns it. */
export interface BookingView extends BookingRecord {
  /** Decided here so the client never compares dates with its own clock. */
  canCancel: boolean;
}

export interface BookingService {
  book(userId: string, eventId: string, tickets: number): Promise<BookingView>;
}

export interface BookingServiceDependencies {
  bookings: BookingRepository;
  clock: Clock;
}

/** Business rules for booking tickets. */
export function createBookingService({
  bookings,
  clock,
}: BookingServiceDependencies): BookingService {
  function toView(booking: BookingRecord, now: Date): BookingView {
    const canCancel =
      booking.status === 'CONFIRMED' && booking.event.startsAt.getTime() > now.getTime();
    return { ...booking, canCancel };
  }

  return {
    async book(userId, eventId, tickets) {
      const now = clock.now();
      const result = await bookings
        .book({ userId, eventId, tickets, now })
        .catch((error: unknown) => {
          // A valid token whose account is gone, the same answer /me gives.
          throw error instanceof UnknownUserError ? invalidToken() : error;
        });
      if (result.booking) {
        return toView(result.booking, now);
      }

      const { event } = result;
      if (!event) {
        throw eventNotFound();
      }
      if (event.startsAt.getTime() <= now.getTime()) {
        throw eventAlreadyStarted();
      }
      throw AppError.conflict(`Not enough seats: ${event.seatsAvailable} available`, {
        code: 'NOT_ENOUGH_SEATS',
      });
    },
  };
}
