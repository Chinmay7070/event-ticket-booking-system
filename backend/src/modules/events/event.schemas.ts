import { z } from 'zod';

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
    .max(120, `${label} must be at most 120 characters`);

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
