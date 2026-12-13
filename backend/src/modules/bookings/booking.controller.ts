import type { RequestHandler } from 'express';
import { authenticatedUser } from '../../middleware/authenticate.js';
import type { PaginationQuery } from '../../shared/utils/pagination.js';
import type { EventIdParams } from '../events/event.schemas.js';
import type { BookingIdParams, BookTicketsInput } from './booking.schemas.js';
import type { BookingService } from './booking.service.js';

export interface BookingController {
  book: RequestHandler;
  listMine: RequestHandler;
  cancel: RequestHandler;
}

/** Thin HTTP layer. The user id always comes from the verified token. */
export function createBookingController(service: BookingService): BookingController {
  return {
    async cancel(req, res) {
      const { id } = req.params as BookingIdParams;
      res.status(200).json(await service.cancel(authenticatedUser(req).id, id));
    },

    async listMine(req, res) {
      // validate() replaced req.query with the parsed values.
      const query = req.query as unknown as PaginationQuery;
      res.status(200).json(await service.listMine(authenticatedUser(req).id, query));
    },

    async book(req, res) {
      const { id } = req.params as EventIdParams;
      const { tickets } = req.body as BookTicketsInput;
      const booking = await service.book(authenticatedUser(req).id, id, tickets);
      res.status(201).json(booking);
    },
  };
}
