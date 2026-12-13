import { AppError } from '../../shared/errors/app-error.js';
import type { Clock } from '../../shared/utils/clock.js';
import { DuplicateEventCodeError, EventHasBookingsError } from './event.repository.js';
import type { EventRecord, EventRepository } from './event.repository.js';
import type { CreateEventInput, SearchEventsQuery, UpdateEventInput } from './event.schemas.js';

export interface EventPage {
  events: EventRecord[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface EventService {
  create(input: CreateEventInput): Promise<EventRecord>;
  /** Upcoming events only. With no filters this is the plain event list. */
  search(query: SearchEventsQuery): Promise<EventPage>;
  update(id: string, changes: UpdateEventInput): Promise<EventRecord>;
  remove(id: string): Promise<void>;
  addSeats(id: string, seats: number): Promise<EventRecord>;
}

export interface EventServiceDependencies {
  events: EventRepository;
  clock: Clock;
}

const eventNotFound = () => AppError.notFound('Event not found', { code: 'EVENT_NOT_FOUND' });

/** Turns the repository's duplicate-code error into the API's 409. */
function rethrowAsHttpError(error: unknown): never {
  if (error instanceof DuplicateEventCodeError) {
    throw AppError.conflict('An event with this code already exists', {
      code: 'EVENT_CODE_TAKEN',
    });
  }
  throw error;
}

/** Business rules for events. */
export function createEventService({ events, clock }: EventServiceDependencies): EventService {
  /** Why a write that only applies to upcoming events changed nothing. */
  async function whyNotUpdated(id: string): Promise<AppError> {
    return (await events.exists(id))
      ? AppError.conflict('This event has already started', { code: 'EVENT_ALREADY_STARTED' })
      : eventNotFound();
  }

  /** Same 400 shape as a schema failure, so the client handles both alike. */
  function assertStartsInFuture(startsAt: Date): void {
    if (startsAt.getTime() <= clock.now().getTime()) {
      throw AppError.badRequest('Request validation failed', {
        code: 'VALIDATION_ERROR',
        details: [{ path: 'startsAt', message: 'Start time must be in the future' }],
      });
    }
  }

  return {
    async search({ page, pageSize, ...filters }) {
      const { events: found, total } = await events.search(
        // Set last, so no filter can ever widen the result to past events.
        { ...filters, startsAfter: clock.now() },
        { skip: (page - 1) * pageSize, take: pageSize },
      );
      return {
        events: found,
        pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
      };
    },

    async create(input) {
      assertStartsInFuture(input.startsAt);
      try {
        // No "is the code free?" check first: the unique index answers that
        // without a race between two requests.
        return await events.create(input);
      } catch (error) {
        rethrowAsHttpError(error);
      }
    },

    async update(id, changes) {
      if (changes.startsAt) {
        assertStartsInFuture(changes.startsAt);
      }
      // Bookings store their own price snapshot, so a new price leaves them alone.
      // A started event is locked: moving it forward would reopen it for
      // booking and cancellation. The condition is part of the update itself.
      const updated = await events.update(id, changes, clock.now()).catch(rethrowAsHttpError);
      if (!updated) {
        throw await whyNotUpdated(id);
      }
      return updated;
    },

    async remove(id) {
      let removed: boolean;
      try {
        removed = await events.remove(id);
      } catch (error) {
        if (error instanceof EventHasBookingsError) {
          throw AppError.conflict('This event has bookings, so it cannot be deleted', {
            code: 'EVENT_HAS_BOOKINGS',
          });
        }
        throw error;
      }
      if (!removed) {
        throw eventNotFound();
      }
    },

    async addSeats(id, seats) {
      const updated = await events.addSeats(id, seats, clock.now());
      if (!updated) {
        throw await whyNotUpdated(id);
      }
      return updated;
    },
  };
}
