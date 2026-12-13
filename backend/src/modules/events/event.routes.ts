import { Router } from 'express';
import type { RequestHandler } from 'express';
import { requireRole } from '../../middleware/require-role.js';
import { validate } from '../../middleware/validate.js';
import type { EventController } from './event.controller.js';
import {
  addSeatsSchema,
  createEventSchema,
  eventIdParamsSchema,
  listEventsQuerySchema,
  searchEventsQuerySchema,
  updateEventSchema,
} from './event.schemas.js';

export interface EventRouterDependencies {
  controller: EventController;
  authenticate: RequestHandler;
}

/** Routes mounted at /api/events. */
export function createEventRouter({ controller, authenticate }: EventRouterDependencies): Router {
  const router = Router();
  const adminOnly = requireRole('ADMIN');
  const validId = validate(eventIdParamsSchema, 'params');

  router.get('/', authenticate, validate(listEventsQuerySchema, 'query'), controller.search);
  router.get(
    '/search',
    authenticate,
    validate(searchEventsQuerySchema, 'query'),
    controller.search,
  );

  // Order matters: who are you (401), may you (403), is the input valid (400).
  router.post('/', authenticate, adminOnly, validate(createEventSchema), controller.create);
  router.put(
    '/:id',
    authenticate,
    adminOnly,
    validId,
    validate(updateEventSchema),
    controller.update,
  );
  router.delete('/:id', authenticate, adminOnly, validId, controller.remove);
  router.post(
    '/:id/add-seats',
    authenticate,
    adminOnly,
    validId,
    validate(addSeatsSchema),
    controller.addSeats,
  );

  return router;
}
