import { z } from 'zod';

const MAX_TICKETS = 10_000;

/** Body of POST /api/events/:id/book. Strings are not converted to numbers. */
export const bookTicketsSchema = z.object({
  tickets: z
    .number('Tickets must be a number')
    .int('Tickets must be a whole number')
    .min(1, 'Book at least 1 ticket')
    .max(MAX_TICKETS, `Book at most ${MAX_TICKETS} tickets at a time`),
});

export const bookingIdParamsSchema = z.object({ id: z.uuid('Booking id must be a valid UUID') });

export type BookingIdParams = z.infer<typeof bookingIdParamsSchema>;
export type BookTicketsInput = z.infer<typeof bookTicketsSchema>;
