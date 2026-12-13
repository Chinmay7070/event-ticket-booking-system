import { describe, expect, it } from 'vitest';
import { isBookable } from './bookable';

const now = new Date('2027-03-01T12:00:00.000Z');
const event = (seatsAvailable: number, startsAt = '2027-03-02T12:00:00.000Z') => ({
  seatsAvailable,
  startsAt,
});

describe('isBookable', () => {
  it('allows an upcoming event with seats left', () => {
    expect(isBookable(event(1), now)).toEqual({ bookable: true });
  });

  it('refuses a sold-out event and says why', () => {
    expect(isBookable(event(0), now)).toEqual({ bookable: false, reason: 'Sold out' });
  });

  it.each([
    ['starts exactly now', now.toISOString()],
    ['started earlier', '2027-03-01T11:59:59.000Z'],
  ])('refuses an event that %s', (_case, startsAt) => {
    expect(isBookable(event(5, startsAt), now)).toEqual({
      bookable: false,
      reason: 'This event has already started',
    });
  });

  it('reports the start time first when the event is also sold out', () => {
    expect(isBookable(event(0, now.toISOString()), now)).toEqual({
      bookable: false,
      reason: 'This event has already started',
    });
  });
});
