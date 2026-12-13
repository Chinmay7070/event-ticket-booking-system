import type { PrismaClient } from '../../generated/prisma/client.js';
import { isUniqueViolation } from '../../shared/database/db-errors.js';
import type { CreateEventInput, EventCategory } from './event.schemas.js';

/** An event as the API returns it. Dates become ISO strings in the JSON response. */
export interface EventRecord {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  ticketPricePaise: number;
  seatsAvailable: number;
  createdAt: Date;
  updatedAt: Date;
}

/** What the events service needs from storage. Unit tests pass a fake. */
export interface EventRepository {
  /** Throws DuplicateEventCodeError when the code is already used. */
  create(event: CreateEventInput): Promise<EventRecord>;
}

/** Raised when the unique index on events.code rejects a write. */
export class DuplicateEventCodeError extends Error {
  constructor() {
    super('An event with this code already exists');
    this.name = 'DuplicateEventCodeError';
  }
}

/** The columns that make up the response shape, and nothing else. */
const eventFields = {
  id: true,
  code: true,
  name: true,
  venue: true,
  category: true,
  startsAt: true,
  ticketPricePaise: true,
  seatsAvailable: true,
  createdAt: true,
  updatedAt: true,
} as const;

/** Prisma implementation. Only repositories talk to the database. */
export function createEventRepository(prisma: PrismaClient): EventRepository {
  return {
    async create(event) {
      try {
        return await prisma.event.create({ data: event, select: eventFields });
      } catch (error) {
        // code is the only unique column a client chooses, so this means it is taken.
        if (isUniqueViolation(error)) {
          throw new DuplicateEventCodeError();
        }
        throw error;
      }
    },
  };
}
