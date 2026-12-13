import type { RequestHandler, Router } from 'express';
import type { Clock } from '../../shared/utils/clock.js';
import { createEventController } from './event.controller.js';
import type { EventRepository } from './event.repository.js';
import { createEventRouter } from './event.routes.js';
import { createEventService } from './event.service.js';

export interface EventsModuleDependencies {
  events: EventRepository;
  clock: Clock;
  /** Comes from the auth module. */
  authenticate: RequestHandler;
}

/** Wires the events pieces together and returns the router to mount at /api/events. */
export function createEventsModule({ events, clock, authenticate }: EventsModuleDependencies): {
  router: Router;
} {
  const service = createEventService({ events, clock });
  const controller = createEventController(service);

  return { router: createEventRouter({ controller, authenticate }) };
}
