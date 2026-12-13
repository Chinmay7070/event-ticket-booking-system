import type { PrismaClient } from '../../generated/prisma/client.js';
import { isForeignKeyViolation } from '../../shared/database/db-errors.js';
import type { PageRequest } from '../../shared/utils/pagination.js';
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

export interface Cancellation {
  bookingId: string;
  /** Only this user's booking can be cancelled. */
  userId: string;
  /** The moment of cancelling: the event must start after it. */
  now: Date;
}

/**
 * Either the cancelled booking, or why nothing changed: the state of the booking
 * as seen by the same transaction, or null when this user has no such booking.
 */
export type CancelResult =
  | { booking: BookingRecord }
  | { booking: null; existing: { status: BookingStatus; startsAt: Date } | null };

/** What the bookings service needs from storage. Unit tests pass a fake. */
export interface BookingRepository {
  /**
   * Takes the seats and stores the booking atomically, or does neither.
   * Throws UnknownUserError when the user no longer exists.
   */
  book(request: NewBooking): Promise<BookResult>;
  /** Cancels the booking and returns its seats atomically, or does neither. */
  cancel(request: Cancellation): Promise<CancelResult>;
  /** One page of the user's own bookings, newest first, and how many they have. */
  listForUser(
    userId: string,
    page: PageRequest,
  ): Promise<{ bookings: BookingRecord[]; total: number }>;
}

/** Raised when a booking would belong to a user that no longer exists. */
export class UnknownUserError extends Error {
  constructor() {
    super('The user does not exist');
    this.name = 'UnknownUserError';
  }
}

/** The columns that make up a BookingRecord. */
const bookingFields = {
  id: true,
  tickets: true,
  unitPricePaise: true,
  totalPricePaise: true,
  status: true,
  bookedAt: true,
  cancelledAt: true,
  event: {
    select: { id: true, code: true, name: true, venue: true, category: true, startsAt: true },
  },
} as const;

/** The total is a BIGINT column. Its largest value (1e11) is exact as a number. */
function toRecord<T extends { totalPricePaise: bigint }>(row: T) {
  return { ...row, totalPricePaise: Number(row.totalPricePaise) };
}

/** Prisma implementation. Only repositories talk to the database. */
export function createBookingRepository(prisma: PrismaClient): BookingRepository {
  return {
    cancel({ bookingId, userId, now }) {
      return prisma.$transaction(async (tx) => {
        // Every condition is part of the update, so of two simultaneous cancels
        // only one can change the row, and the seats come back once.
        const { count } = await tx.booking.updateMany({
          where: { id: bookingId, userId, status: 'CONFIRMED', event: { startsAt: { gt: now } } },
          data: { status: 'CANCELLED', cancelledAt: now },
        });

        // Filtered by user too: someone else's booking looks like no booking.
        const row = await tx.booking.findFirst({
          where: { id: bookingId, userId },
          select: { ...bookingFields, eventId: true },
        });

        if (count === 0) {
          const existing = row && { status: row.status, startsAt: row.event.startsAt };
          return { booking: null, existing };
        }
        const { eventId, ...booking } = row!;
        await tx.event.update({
          where: { id: eventId },
          data: { seatsAvailable: { increment: booking.tickets } },
        });
        return { booking: toRecord(booking) };
      });
    },

    async listForUser(userId, { skip, take }) {
      const where = { userId };
      // One snapshot for both queries, so the total always matches the page.
      const [rows, total] = await prisma.$transaction(
        [
          prisma.booking.findMany({
            where,
            select: bookingFields,
            // id breaks ties, so pages never overlap.
            orderBy: [{ bookedAt: 'desc' }, { id: 'desc' }],
            skip,
            take,
          }),
          prisma.booking.count({ where }),
        ],
        { isolationLevel: 'RepeatableRead' },
      );
      return { bookings: rows.map(toRecord), total };
    },

    async book({ userId, eventId, tickets, now }) {
      try {
        return await prisma.$transaction(async (tx) => {
          // Check and take the seats in one statement. Postgres re-checks the
          // condition after waiting for a concurrent booking, so seats cannot
          // be oversold. The row stays locked until this transaction ends.
          const { count } = await tx.event.updateMany({
            where: { id: eventId, seatsAvailable: { gte: tickets }, startsAt: { gt: now } },
            data: { seatsAvailable: { decrement: tickets } },
          });
          if (count === 0) {
            const event = await tx.event.findUnique({
              where: { id: eventId },
              select: { startsAt: true, seatsAvailable: true },
            });
            return { booking: null, event };
          }

          // Read under our row lock: the price cannot change before we commit.
          const { ticketPricePaise } = await tx.event.findUniqueOrThrow({
            where: { id: eventId },
            select: { ticketPricePaise: true },
          });
          const row = await tx.booking.create({
            data: {
              userId,
              eventId,
              tickets,
              unitPricePaise: ticketPricePaise,
              totalPricePaise: BigInt(ticketPricePaise) * BigInt(tickets),
              status: 'CONFIRMED',
              bookedAt: now,
            },
            select: bookingFields,
          });
          return { booking: toRecord(row) };
        });
      } catch (error) {
        // The event row is locked by us, so the missing parent can only be the user.
        if (isForeignKeyViolation(error)) {
          throw new UnknownUserError();
        }
        throw error;
      }
    },
  };
}
