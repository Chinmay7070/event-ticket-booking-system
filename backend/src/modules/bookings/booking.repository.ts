import type { EventCategory } from '../events/event.schemas.js';

export type BookingStatus = 'CONFIRMED' | 'CANCELLED';

/** A booking with the event details a user needs to see next to it. */
export interface BookingRecord {
  id: string;
  tickets: number;
  unitPricePaise: number;
  totalPricePaise: number;
  status: BookingStatus;
  bookedAt: Date;
  cancelledAt: Date | null;
  event: {
    id: string;
    code: string;
    name: string;
    venue: string;
    category: EventCategory;
    startsAt: Date;
  };
}

export interface NewBooking {
  userId: string;
  eventId: string;
  tickets: number;
  /** The moment of booking: the event must start after it. */
  now: Date;
}

/**
 * Either the stored booking, or why nothing was written: the state of the event
 * as seen by the same transaction, or null when there is no such event.
 */
export type BookResult =
  | { booking: BookingRecord }
  | { booking: null; event: { startsAt: Date; seatsAvailable: number } | null };

/** What the bookings service needs from storage. Unit tests pass a fake. */
export interface BookingRepository {
  /** Takes the seats and stores the booking atomically, or does neither. */
  book(request: NewBooking): Promise<BookResult>;
}
