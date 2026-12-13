import type { CreateEventInput, EventCategory } from './event.schemas.js';

/** An event as the API returns it. Dates become ISO strings in the JSON response. */
export interface EventRecord {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  ticketPricePaise: number;
  seatsAvailable: number;
  createdAt: Date;
  updatedAt: Date;
}

/** What the events service needs from storage. Unit tests pass a fake. */
export interface EventRepository {
  /** Throws DuplicateEventCodeError when the code is already used. */
  create(event: CreateEventInput): Promise<EventRecord>;
}

/** Raised when the unique index on events.code rejects a write. */
export class DuplicateEventCodeError extends Error {
  constructor() {
    super('An event with this code already exists');
    this.name = 'DuplicateEventCodeError';
  }
}
