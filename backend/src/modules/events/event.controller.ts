import type { RequestHandler } from 'express';
import type { CreateEventInput, SearchEventsQuery } from './event.schemas.js';
import type { EventService } from './event.service.js';

export interface EventController {
  /** Serves both the list and the search: the list is a search with no filters. */
  search: RequestHandler;
  create: RequestHandler;
}

/** Thin HTTP layer: validate() has already parsed the input, the service holds the rules. */
export function createEventController(service: EventService): EventController {
  return {
    async search(req, res) {
      // validate() replaced req.query with the parsed values.
      const page = await service.search(req.query as unknown as SearchEventsQuery);
      res.status(200).json(page);
    },

    async create(req, res) {
      const event = await service.create(req.body as CreateEventInput);
      res.status(201).json(event);
    },
  };
}
