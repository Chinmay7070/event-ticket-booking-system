import { AppError } from '../../shared/errors/app-error.js';
import type { Clock } from '../../shared/utils/clock.js';
import { toPageRequest, toPagination } from '../../shared/utils/pagination.js';
import type { Pagination, PaginationQuery } from '../../shared/utils/pagination.js';
import { invalidToken } from '../auth/auth.errors.js';
import { eventAlreadyStarted, eventNotFound } from '../events/event.errors.js';
import { UnknownUserError } from './booking.repository.js';
import type { BookingRecord, BookingRepository } from './booking.repository.js';

/** A booking as the API returns it. */
export interface BookingView extends BookingRecord {
  /** Decided here so the client never compares dates with its own clock. */
  canCancel: boolean;
}

export interface BookingPage {
  bookings: BookingView[];
  pagination: Pagination;
}

export interface BookingService {
  book(userId: string, eventId: string, tickets: number): Promise<BookingView>;
  listMine(userId: string, query: PaginationQuery): Promise<BookingPage>;
  cancel(userId: string, bookingId: string): Promise<BookingView>;
}

export interface BookingServiceDependencies {
  bookings: BookingRepository;
  clock: Clock;
}

/** Business rules for bookings. */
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
    async cancel(userId, bookingId) {
      const now = clock.now();
      const result = await bookings.cancel({ bookingId, userId, now });
      if (result.booking) {
        return toView(result.booking, now);
      }

      const { existing } = result;
      if (!existing) {
        // 404, not 403, for another user's booking too: a 403 would confirm that
        // the id exists and let someone probe for other people's bookings (IDOR).
        // Admins get the same answer, as only the booker may cancel.
        throw AppError.notFound('Booking not found', { code: 'BOOKING_NOT_FOUND' });
      }
      if (existing.status === 'CANCELLED') {
        throw AppError.conflict('This booking is already cancelled', {
          code: 'BOOKING_ALREADY_CANCELLED',
        });
      }
      // Confirmed and yet not updated: the event has started.
      throw eventAlreadyStarted();
    },

    async listMine(userId, query) {
      const { bookings: found, total } = await bookings.listForUser(userId, toPageRequest(query));
      const now = clock.now();
      return {
        bookings: found.map((booking) => toView(booking, now)),
        pagination: toPagination(query, total),
      };
    },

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
