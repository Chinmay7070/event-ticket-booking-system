import type { RequestHandler } from 'express';
import type { CreateEventInput } from './event.schemas.js';
import type { EventService } from './event.service.js';

export interface EventController {
  create: RequestHandler;
}

/** Thin HTTP layer: validate() has already parsed the input, the service holds the rules. */
export function createEventController(service: EventService): EventController {
  return {
    async create(req, res) {
      const event = await service.create(req.body as CreateEventInput);
      res.status(201).json(event);
    },
  };
}
