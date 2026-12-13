import { AppError } from '../../shared/errors/app-error.js';
import type { Clock } from '../../shared/utils/clock.js';
import { DuplicateEventCodeError } from './event.repository.js';
import type { EventRecord, EventRepository } from './event.repository.js';
import type { CreateEventInput } from './event.schemas.js';

export interface EventService {
  create(input: CreateEventInput): Promise<EventRecord>;
}

export interface EventServiceDependencies {
  events: EventRepository;
  clock: Clock;
}

/** Business rules for events. */
export function createEventService({ events, clock }: EventServiceDependencies): EventService {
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
    async create(input) {
      assertStartsInFuture(input.startsAt);
      try {
        // No "is the code free?" check first: the unique index answers that
        // without a race between two requests.
        return await events.create(input);
      } catch (error) {
        if (error instanceof DuplicateEventCodeError) {
          throw AppError.conflict('An event with this code already exists', {
            code: 'EVENT_CODE_TAKEN',
          });
        }
        throw error;
      }
    },
  };
}
