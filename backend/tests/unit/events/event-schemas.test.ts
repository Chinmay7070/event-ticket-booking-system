import { describe, expect, it } from 'vitest';
import {
  addSeatsSchema,
  createEventSchema,
  eventIdParamsSchema,
  listEventsQuerySchema,
  searchEventsQuerySchema,
  updateEventSchema,
} from '../../../src/modules/events/event.schemas.js';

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

/** The query parameters that fail. Query values always arrive as strings. */
function failedParams(query: Record<string, unknown>): string[] {
  const result = searchEventsQuerySchema.safeParse(query);
  return result.success ? [] : [...new Set(result.error.issues.map((i) => i.path.join('.')))];
}

describe('list and search query schemas', () => {
  it('defaults to page 1 with 20 events, and listing takes no filters', () => {
    expect(listEventsQuerySchema.parse({ name: 'rock' })).toEqual({ page: 1, pageSize: 20 });
    expect(searchEventsQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
  });

  it('converts every filter from its query-string form', () => {
    const result = searchEventsQuerySchema.parse({
      page: '2',
      pageSize: '100',
      name: ' rock ',
      venue: 'arena',
      category: 'sports',
      from: '2027-03-01T00:00:00+05:30',
      to: '2027-04-01T00:00:00Z',
      minPricePaise: '100',
      maxPricePaise: '100',
    });

    expect(result).toEqual({
      page: 2,
      pageSize: 100,
      name: 'rock',
      venue: 'arena',
      category: 'SPORTS',
      from: new Date('2027-02-28T18:30:00.000Z'),
      to: new Date('2027-04-01T00:00:00.000Z'),
      minPricePaise: 100,
      maxPricePaise: 100,
    });
  });

  it('treats a blank value, as an empty form field sends it, as not given', () => {
    expect(
      searchEventsQuerySchema.parse({ page: '', name: '  ', category: '', minPricePaise: '' }),
    ).toEqual({ page: 1, pageSize: 20 });
  });

  it('rejects a page size above 100 and a page below 1', () => {
    expect(failedParams({ pageSize: '101' })).toEqual(['pageSize']);
    expect(failedParams({ page: '0' })).toEqual(['page']);
  });

  it('rejects a price or page too large for the database', () => {
    expect(failedParams({ maxPricePaise: '3000000000' })).toEqual(['maxPricePaise']);
    expect(failedParams({ page: '1000001' })).toEqual(['page']);
  });

  it('rejects a date without an offset', () => {
    expect(failedParams({ from: '2027-03-01' })).toEqual(['from']);
  });

  it('rejects a range that is back to front', () => {
    expect(failedParams({ from: '2027-04-01T00:00:00Z', to: '2027-03-01T00:00:00Z' })).toEqual([
      'from',
    ]);
    expect(failedParams({ minPricePaise: '200', maxPricePaise: '100' })).toEqual(['minPricePaise']);
  });
});

describe('updateEventSchema', () => {
  const failed = (body: unknown) =>
    updateEventSchema.safeParse(body).error?.issues.map((i) => i.path.join('.'));

  it('accepts any one field, normalised like on create', () => {
    expect(updateEventSchema.parse({ code: ' new-1 ' })).toEqual({ code: 'NEW-1' });
    expect(failed({ name: 'A' })).toEqual(['name']);
  });

  it('needs at least one field it knows', () => {
    expect(failed({})).toEqual(['']);
    expect(failed({ colour: 'red' })).toEqual(['']);
  });

  it('refuses seatsAvailable instead of silently ignoring it', () => {
    expect(failed({ name: 'New name', seatsAvailable: 5 })).toEqual(['seatsAvailable']);
  });
});

describe('eventIdParamsSchema', () => {
  it('accepts only a UUID', () => {
    expect(
      eventIdParamsSchema.safeParse({ id: '5f1c2f9e-3a77-4a52-9d1e-0c2b7a1d9e11' }).success,
    ).toBe(true);
    expect(eventIdParamsSchema.safeParse({ id: '42' }).success).toBe(false);
  });
});

describe('addSeatsSchema', () => {
  it('accepts a whole number of seats from 1 to 10,000', () => {
    const ok = (seats: unknown) => addSeatsSchema.safeParse({ seats }).success;

    expect([ok(1), ok(10_000)]).toEqual([true, true]);
    expect([ok(0), ok(10_001), ok(1.5), ok('5'), ok(undefined)]).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);
  });
});

describe('NUL characters, which Postgres cannot store', () => {
  it('are rejected in event text and search filters, not passed to the database', () => {
    expect(failedFields({ name: 'ab\u0000c' })).toEqual(['name']);
    expect(failedFields({ venue: 'ab\u0000c' })).toEqual(['venue']);
    expect(failedParams({ name: '\u0000', venue: 'a\u0000' })).toEqual(['name', 'venue']);
  });
});
