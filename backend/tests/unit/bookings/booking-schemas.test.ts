import { describe, expect, it } from 'vitest';
import { bookTicketsSchema } from '../../../src/modules/bookings/booking.schemas.js';

describe('bookTicketsSchema', () => {
  it('accepts a whole number of tickets from 1 to 10,000 and nothing else', () => {
    const ok = (tickets: unknown) => bookTicketsSchema.safeParse({ tickets }).success;

    expect([1, 10_000].filter(ok)).toEqual([1, 10_000]);
    expect([0, -1, 1.5, 10_001, '2', null, undefined].filter(ok)).toEqual([]);
  });
});
