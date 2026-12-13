import { z } from 'zod';
import { fromLocalInput, toLocalInput } from '../../lib/datetime-local';
import { rupeesToPaise } from '../../lib/money';
import { CATEGORIES } from '../events/types';
import type { TicketEvent } from '../events/types';

/** Every field as its input holds it. */
export interface EventFormValues {
  code: string;
  name: string;
  venue: string;
  category: string;
  /** A datetime-local value. */
  startsAt: string;
  /** Rupees. */
  price: string;
  /** Only used when creating. */
  seats: string;
}

export const EVENT_FIELDS = [
  'code',
  'name',
  'venue',
  'category',
  'startsAt',
  'price',
  'seats',
] as const;

/** The limits of docs/api.md. */
const MAX_PRICE_PAISE = 10_000_000;
const MAX_SEATS = 100_000;

const label = (name: string) =>
  z
    .string()
    .trim()
    .min(2, `${name} must be at least 2 characters`)
    .max(120, `${name} must be at most 120 characters`);

const seats = z
  .string()
  .refine(
    (value) => /^\d+$/.test(value) && Number(value) <= MAX_SEATS,
    'Enter a whole number of seats from 0 to 1,00,000',
  );

/**
 * Pass the starting values when editing: seats are then not part of the form,
 * and an untouched start time is not judged, since it will not be sent.
 */
export function eventFormSchema(initial?: EventFormValues) {
  return z.object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9-]{3,20}$/, 'Code must be 3 to 20 letters, digits or hyphens'),
    name: label('Name'),
    venue: label('Venue'),
    category: z
      .string()
      .refine((value) => CATEGORIES.some((c) => c === value), 'Choose a category'),
    startsAt: z.string().superRefine((value, context) => {
      const iso = fromLocalInput(value);
      if (!iso) {
        context.addIssue({ code: 'custom', message: 'Choose a date and time' });
      } else if (value !== initial?.startsAt && Date.parse(iso) <= Date.now()) {
        context.addIssue({ code: 'custom', message: 'Start time must be in the future' });
      }
    }),
    price: z.string().refine((value) => {
      const paise = rupeesToPaise(value);
      return paise !== undefined && paise <= MAX_PRICE_PAISE;
    }, 'Enter a price from ₹0 to ₹1,00,000'),
    seats: initial ? z.string() : seats,
  });
}

export function toFormValues(event?: TicketEvent): EventFormValues {
  if (!event) {
    return { code: '', name: '', venue: '', category: '', startsAt: '', price: '', seats: '' };
  }
  return {
    code: event.code,
    name: event.name,
    venue: event.venue,
    category: event.category,
    startsAt: toLocalInput(event.startsAt),
    price: String(event.ticketPricePaise / 100),
    seats: '',
  };
}

/** The editable fields under their API names. Call only with validated values. */
const toFields = (values: EventFormValues) => ({
  code: values.code,
  name: values.name,
  venue: values.venue,
  category: values.category,
  startsAt: values.startsAt,
  ticketPricePaise: rupeesToPaise(values.price),
});

export const toCreateBody = (values: EventFormValues) => ({
  ...toFields(values),
  startsAt: fromLocalInput(values.startsAt),
  seatsAvailable: Number(values.seats),
});

/**
 * What an edit should send. Inputs are compared, not instants, so the seconds
 * the input cannot show never look like a change.
 */
export function toChanges(initial: EventFormValues, values: EventFormValues) {
  const before: Record<string, unknown> = toFields(initial);
  const changes: Record<string, unknown> = Object.fromEntries(
    Object.entries(toFields(values)).filter(([key, value]) => value !== before[key]),
  );
  if ('startsAt' in changes) {
    changes.startsAt = fromLocalInput(values.startsAt);
  }
  return changes;
}
