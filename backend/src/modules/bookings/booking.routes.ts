import { Router } from 'express';
import type { RequestHandler } from 'express';
import { validate } from '../../middleware/validate.js';
import { paginationQuerySchema } from '../../shared/utils/pagination.js';
import { eventIdParamsSchema } from '../events/event.schemas.js';
import type { BookingController } from './booking.controller.js';
import { bookTicketsSchema } from './booking.schemas.js';

export interface BookingRouterDependencies {
  controller: BookingController;
  authenticate: RequestHandler;
}

/** Routes mounted at /api. Any signed-in user may use them. */
export function createBookingRouter({
  controller,
  authenticate,
}: BookingRouterDependencies): Router {
  const router = Router();

  router.post(
    '/events/:id/book',
    authenticate,
    validate(eventIdParamsSchema, 'params'),
    validate(bookTicketsSchema),
    controller.book,
  );
  router.get(
    '/bookings/me',
    authenticate,
    validate(paginationQuerySchema, 'query'),
    controller.listMine,
  );

  return router;
}
