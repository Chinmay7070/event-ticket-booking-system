import type { RequestHandler } from 'express';
import type {
  AddSeatsInput,
  CreateEventInput,
  EventIdParams,
  SearchEventsQuery,
  UpdateEventInput,
} from './event.schemas.js';
import type { EventService } from './event.service.js';

export interface EventController {
  /** Serves both the list and the search: the list is a search with no filters. */
  search: RequestHandler;
  create: RequestHandler;
  update: RequestHandler;
  remove: RequestHandler;
  addSeats: RequestHandler;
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

    async update(req, res) {
      const { id } = req.params as EventIdParams;
      const event = await service.update(id, req.body as UpdateEventInput);
      res.status(200).json(event);
    },

    async remove(req, res) {
      const { id } = req.params as EventIdParams;
      await service.remove(id);
      res.status(204).end();
    },

    async addSeats(req, res) {
      const { id } = req.params as EventIdParams;
      const { seats } = req.body as AddSeatsInput;
      res.status(200).json(await service.addSeats(id, seats));
    },
  };
}
