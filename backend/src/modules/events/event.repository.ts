import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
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

/** Filters for a search. startsAfter is always set: past events are never listed. */
export interface EventSearchCriteria {
  startsAfter: Date;
  name?: string | undefined;
  venue?: string | undefined;
  category?: EventCategory | undefined;
  from?: Date | undefined;
  to?: Date | undefined;
  minPricePaise?: number | undefined;
  maxPricePaise?: number | undefined;
}

export interface PageRequest {
  skip: number;
  take: number;
}

/** What the events service needs from storage. Unit tests pass a fake. */
export interface EventRepository {
  /** Throws DuplicateEventCodeError when the code is already used. */
  create(event: CreateEventInput): Promise<EventRecord>;
  /** One page of matches sorted by start time then code, and the total number of matches. */
  search(
    criteria: EventSearchCriteria,
    page: PageRequest,
  ): Promise<{ events: EventRecord[]; total: number }>;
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

/**
 * Prisma puts "contains" text into an ILIKE pattern without escaping it, so
 * "%" or "_" typed by a user would match anything. Backslash is the default
 * escape character of LIKE in Postgres.
 */
const escapeLikePattern = (text: string) => text.replace(/[\\%_]/g, '\\$&');

/** A case-insensitive "contains" filter, or nothing when no text was given. */
function containing(text: string | undefined): Prisma.StringFilter<'Event'> | undefined {
  return text === undefined
    ? undefined
    : { contains: escapeLikePattern(text), mode: 'insensitive' };
}

function toWhere(criteria: EventSearchCriteria): Prisma.EventWhereInput {
  const { startsAfter, name, venue, category, from, to, minPricePaise, maxPricePaise } = criteria;
  return {
    // Prisma ignores conditions whose value is undefined. The conditions on
    // startsAt are combined, so "from" can narrow the range but never open it.
    name: containing(name),
    venue: containing(venue),
    category,
    startsAt: { gt: startsAfter, gte: from, lte: to },
    ticketPricePaise: { gte: minPricePaise, lte: maxPricePaise },
  };
}

/** Prisma implementation. Only repositories talk to the database. */
export function createEventRepository(prisma: PrismaClient): EventRepository {
  return {
    async search(criteria, { skip, take }) {
      const where = toWhere(criteria);
      // One snapshot for both queries, so the total always matches the page.
      const [events, total] = await prisma.$transaction(
        [
          prisma.event.findMany({
            where,
            select: eventFields,
            orderBy: [{ startsAt: 'asc' }, { code: 'asc' }],
            skip,
            take,
          }),
          prisma.event.count({ where }),
        ],
        { isolationLevel: 'RepeatableRead' },
      );
      return { events, total };
    },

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
