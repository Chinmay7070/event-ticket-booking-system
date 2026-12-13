import { z } from 'zod';
import { hasNoNullCharacter } from '../../shared/utils/text.js';

/** Mirrors the event_category enum in the database. */
export const EVENT_CATEGORIES = ['CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE'] as const;

export type EventCategory = (typeof EVENT_CATEGORIES)[number];

const MAX_TICKET_PRICE_PAISE = 10_000_000; // 1,00,000 rupees
const MAX_SEATS = 100_000;

/** Upper-cased before it is checked, so "rock-1" and "ROCK-1" are the same code. */
const codeSchema = z
  .string({ error: 'Code is required' })
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9-]{3,20}$/, 'Code must be 3 to 20 letters, digits or hyphens');

/** A trimmed label such as the event name or the venue. */
const textSchema = (label: string) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(2, `${label} must be at least 2 characters`)
    .max(120, `${label} must be at most 120 characters`)
    .refine(hasNoNullCharacter, `${label} contains an invalid character`);

const categorySchema = z
  .string({ error: 'Category is required' })
  .trim()
  .toUpperCase()
  .pipe(z.enum(EVENT_CATEGORIES, `Category must be one of ${EVENT_CATEGORIES.join(', ')}`));

/**
 * The offset is required: without it the same text means a different moment on
 * every server. Whether the moment is in the future is checked by the service,
 * which owns the clock.
 */
const startsAtSchema = z.iso
  .datetime({
    offset: true,
    error: 'Start time must be an ISO 8601 date and time with an offset, e.g. +05:30',
  })
  .transform((value) => new Date(value));

/** A whole number from 0 to `max`. Strings are not converted. */
const wholeNumber = (label: string, max: number) =>
  z
    .number({ error: `${label} must be a number` })
    .int(`${label} must be a whole number`)
    .min(0, `${label} cannot be negative`)
    .max(max, `${label} cannot be more than ${max}`);

/** Body of POST /api/events. Unknown fields such as id are stripped. */
export const createEventSchema = z.object({
  code: codeSchema,
  name: textSchema('Name'),
  venue: textSchema('Venue'),
  category: categorySchema,
  startsAt: startsAtSchema,
  // Money is integer paise, never a float.
  ticketPricePaise: wholeNumber('Ticket price in paise', MAX_TICKET_PRICE_PAISE),
  seatsAvailable: wholeNumber('Seats available', MAX_SEATS),
});

export type CreateEventInput = z.infer<typeof createEventSchema>;

const MAX_PAGE_SIZE = 100;
/** Far beyond any real listing; keeps the database offset a sensible integer. */
const MAX_PAGE = 1_000_000;

/** A whole number that arrives as text in the query string. */
const queryNumber = (label: string, min: number, max: number) =>
  z.coerce
    .number(`${label} must be a number`)
    .int(`${label} must be a whole number`)
    .min(min, `${label} must be at least ${min}`)
    .max(max, `${label} cannot be more than ${max}`);

/** A search form sends "name=" for an empty field. That means "no filter". */
function withoutBlanks(query: unknown): unknown {
  if (typeof query !== 'object' || query === null) {
    return query;
  }
  return Object.fromEntries(
    Object.entries(query).filter(([, value]) => !(typeof value === 'string' && !value.trim())),
  );
}

const paginationFields = {
  page: queryNumber('Page', 1, MAX_PAGE).default(1),
  pageSize: queryNumber('Page size', 1, MAX_PAGE_SIZE).default(20),
};

const filterText = z
  .string()
  .trim()
  .max(120, 'Filter text is at most 120 characters')
  .refine(hasNoNullCharacter, 'Filter text contains an invalid character');

const priceFilter = queryNumber('Price in paise', 0, MAX_TICKET_PRICE_PAISE);

/** Query of GET /api/events: pagination only. */
export const listEventsQuerySchema = z.preprocess(withoutBlanks, z.object(paginationFields));

/** Query of GET /api/events/search. Every filter is optional and they combine. */
export const searchEventsQuerySchema = z.preprocess(
  withoutBlanks,
  z
    .object({
      ...paginationFields,
      name: filterText.optional(),
      venue: filterText.optional(),
      category: categorySchema.optional(),
      from: startsAtSchema.optional(),
      to: startsAtSchema.optional(),
      minPricePaise: priceFilter.optional(),
      maxPricePaise: priceFilter.optional(),
    })
    .superRefine((query, context) => {
      const backToFront = (path: string, message: string) =>
        context.addIssue({ code: 'custom', path: [path], message });

      if (query.from && query.to && query.from > query.to) {
        backToFront('from', 'from cannot be later than to');
      }
      const { minPricePaise: min, maxPricePaise: max } = query;
      if (min !== undefined && max !== undefined && min > max) {
        backToFront('minPricePaise', 'minPricePaise cannot be more than maxPricePaise');
      }
    }),
);

export type SearchEventsQuery = z.infer<typeof searchEventsQuerySchema>;

/**
 * Body of PUT /api/events/:id: any of the create fields, at least one. Seats
 * are refused (not silently dropped): they change only through add-seats,
 * bookings and cancellations, so the count stays consistent.
 */
export const updateEventSchema = createEventSchema
  .omit({ seatsAvailable: true })
  .partial()
  .extend({
    seatsAvailable: z.never('Seats cannot be changed here; use add-seats').optional(),
  })
  .refine((changes) => Object.keys(changes).length > 0, 'Send at least one field to change');

export const eventIdParamsSchema = z.object({ id: z.uuid('Event id must be a valid UUID') });

export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type EventIdParams = z.infer<typeof eventIdParamsSchema>;

const MAX_SEATS_PER_ADDITION = 10_000;

/** Body of POST /api/events/:id/add-seats. */
export const addSeatsSchema = z.object({
  seats: z
    .number('Seats must be a number')
    .int('Seats must be a whole number')
    .min(1, 'Add at least 1 seat')
    .max(MAX_SEATS_PER_ADDITION, `Add at most ${MAX_SEATS_PER_ADDITION} seats at a time`),
});

export type AddSeatsInput = z.infer<typeof addSeatsSchema>;
