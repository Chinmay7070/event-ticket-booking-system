import { Router } from 'express';
import type { RequestHandler } from 'express';
import { requireRole } from '../../middleware/require-role.js';
import { validate } from '../../middleware/validate.js';
import type { EventController } from './event.controller.js';
import { createEventSchema } from './event.schemas.js';

export interface EventRouterDependencies {
  controller: EventController;
  authenticate: RequestHandler;
}

/** Routes mounted at /api/events. */
export function createEventRouter({ controller, authenticate }: EventRouterDependencies): Router {
  const router = Router();
  const adminOnly = requireRole('ADMIN');

  // Order matters: who are you (401), may you (403), is the input valid (400).
  router.post('/', authenticate, adminOnly, validate(createEventSchema), controller.create);

  return router;
}
