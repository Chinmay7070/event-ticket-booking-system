import { describe, expect, it } from 'vitest';
import { createEventSchema } from '../../../src/modules/events/event.schemas.js';

const valid = {
  code: 'ROCK-2027',
  name: 'Rock Night',
  venue: 'City Arena',
  category: 'CONCERT',
  startsAt: '2027-03-01T19:30:00+05:30',
  ticketPricePaise: 150_000,
  seatsAvailable: 200,
};

/** The field paths that fail when `override` is applied to a valid body. */
function failedFields(override: Record<string, unknown>): string[] {
  const result = createEventSchema.safeParse({ ...valid, ...override });
  return result.success ? [] : [...new Set(result.error.issues.map((i) => i.path.join('.')))];
}

describe('createEventSchema', () => {
  it('normalises the input: trims text, upper-cases code and category, parses the date', () => {
    const result = createEventSchema.parse({
      ...valid,
      code: '  rock-2027 ',
      name: '  Rock Night ',
      venue: ' City Arena  ',
      category: 'concert',
    });

    expect(result).toEqual({ ...valid, startsAt: new Date('2027-03-01T14:00:00.000Z') });
  });

  it('strips fields the client must not set', () => {
    const result = createEventSchema.parse({ ...valid, id: 'x', createdAt: '2000-01-01' });

    expect(result).not.toHaveProperty('id');
    expect(result).not.toHaveProperty('createdAt');
  });

  it('requires a code of 3 to 20 letters, digits or hyphens', () => {
    expect(failedFields({ code: 'AB' })).toEqual(['code']);
    expect(failedFields({ code: 'A'.repeat(21) })).toEqual(['code']);
    expect(failedFields({ code: 'ROCK 2027' })).toEqual(['code']);
  });

  it('requires name and venue of 2 to 120 characters after trimming', () => {
    expect(failedFields({ name: ' A ' })).toEqual(['name']);
    expect(failedFields({ venue: 'a'.repeat(121) })).toEqual(['venue']);
  });

  it('accepts only the four categories', () => {
    expect(failedFields({ category: 'OPERA' })).toEqual(['category']);
  });

  it('requires an ISO 8601 datetime with an offset', () => {
    expect(failedFields({ startsAt: '2027-03-01T19:30:00' })).toEqual(['startsAt']);
    expect(failedFields({ startsAt: '2027-03-01' })).toEqual(['startsAt']);
  });

  it('limits price to a whole number of paise from 0 to 10,000,000', () => {
    expect(failedFields({ ticketPricePaise: 0 })).toEqual([]);
    expect(failedFields({ ticketPricePaise: -1 })).toEqual(['ticketPricePaise']);
    expect(failedFields({ ticketPricePaise: 10.5 })).toEqual(['ticketPricePaise']);
    expect(failedFields({ ticketPricePaise: 10_000_001 })).toEqual(['ticketPricePaise']);
  });

  it('limits seats to a whole number from 0 to 100,000', () => {
    expect(failedFields({ seatsAvailable: 0 })).toEqual([]);
    expect(failedFields({ seatsAvailable: -1 })).toEqual(['seatsAvailable']);
    expect(failedFields({ seatsAvailable: 100_001 })).toEqual(['seatsAvailable']);
    expect(failedFields({ seatsAvailable: '200' })).toEqual(['seatsAvailable']);
  });
});
