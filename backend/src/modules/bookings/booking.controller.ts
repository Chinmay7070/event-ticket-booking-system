import type { RequestHandler } from 'express';
import { authenticatedUser } from '../../middleware/authenticate.js';
import type { EventIdParams } from '../events/event.schemas.js';
import type { BookTicketsInput } from './booking.schemas.js';
import type { BookingService } from './booking.service.js';

export interface BookingController {
  book: RequestHandler;
}

/** Thin HTTP layer. The user id always comes from the verified token. */
export function createBookingController(service: BookingService): BookingController {
  return {
    async book(req, res) {
      const { id } = req.params as EventIdParams;
      const { tickets } = req.body as BookTicketsInput;
      const booking = await service.book(authenticatedUser(req).id, id, tickets);
      res.status(201).json(booking);
    },
  };
}
