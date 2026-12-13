import { describe, expect, it } from 'vitest';
import { anEvent } from '../../test/fixtures';
import { eventFormSchema, toChanges, toCreateBody, toFormValues } from './event-form';
import type { EventFormValues } from './event-form';

// The tests run in Asia/Kolkata (UTC+05:30).
const valid: EventFormValues = {
  code: ' rock-2027 ',
  name: ' Rock Night ',
  venue: 'City Arena',
  category: 'CONCERT',
  startsAt: '2099-03-01T19:30',
  price: '1999.99',
  seats: '200',
};

/** The messages per field, for one invalid value on top of valid ones. */
function problems(change: Partial<EventFormValues>, initial?: EventFormValues) {
  const result = eventFormSchema(initial).safeParse({ ...valid, ...change });
  return result.success
    ? {}
    : Object.fromEntries(result.error.issues.map((i) => [i.path[0], i.message]));
}

describe('event form rules', () => {
  it('accepts and normalises valid values', () => {
    expect(eventFormSchema().parse(valid)).toMatchObject({ code: 'ROCK-2027', name: 'Rock Night' });
  });

  it.each<[keyof EventFormValues, string, RegExp]>([
    ['code', 'a b', /3 to 20 letters/],
    ['name', ' x ', /at least 2/],
    ['venue', 'v'.repeat(121), /at most 120/],
    ['category', '', /Choose a category/],
    ['startsAt', '', /Choose a date and time/],
    ['startsAt', '2001-01-01T10:00', /in the future/],
    ['price', '', /₹0 to ₹1,00,000/],
    ['price', '100000.01', /₹0 to ₹1,00,000/],
    ['seats', '1.5', /whole number/],
    ['seats', '100001', /whole number/],
  ])('rejects %s "%s"', (field, value, message) => {
    expect(problems({ [field]: value })[field]).toMatch(message);
  });

  it('when editing, ignores seats and accepts an unchanged start time', () => {
    const initial = { ...valid, startsAt: '2001-01-01T10:00' };

    expect(problems({ startsAt: '2001-01-01T10:00', seats: '' }, initial)).toEqual({});
  });
});

describe('request bodies', () => {
  it('creates with paise and an ISO start time', () => {
    expect(toCreateBody(eventFormSchema().parse(valid))).toEqual({
      code: 'ROCK-2027',
      name: 'Rock Night',
      venue: 'City Arena',
      category: 'CONCERT',
      startsAt: '2099-03-01T14:00:00.000Z',
      ticketPricePaise: 199_999,
      seatsAvailable: 200,
    });
  });

  // The stored time has seconds, which the input cannot show.
  const initial = toFormValues(
    anEvent({ startsAt: '2099-03-01T14:00:42.500Z', ticketPricePaise: 499_950 }),
  );

  it('fills the form from an event', () => {
    expect(initial).toMatchObject({ startsAt: '2099-03-01T19:30', price: '4999.5' });
  });

  it('sends nothing when nothing was changed', () => {
    expect(toChanges(initial, eventFormSchema(initial).parse(initial))).toEqual({});
  });

  it('sends only what changed, and never seats', () => {
    const edited = { ...initial, name: 'Rock Morning', price: '10', seats: '5' };

    expect(toChanges(initial, edited)).toEqual({ name: 'Rock Morning', ticketPricePaise: 1000 });
    expect(toChanges(initial, { ...initial, startsAt: '2099-03-02T19:30' })).toEqual({
      startsAt: '2099-03-02T14:00:00.000Z',
    });
  });
});
