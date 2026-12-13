import { describe, expect, it } from 'vitest';
import { fromLocalInput, toLocalInput } from './datetime-local';

// The tests run in Asia/Kolkata (UTC+05:30).
describe('datetime-local values', () => {
  it('shows an API time as local date and time, to the minute', () => {
    expect(toLocalInput('2027-03-01T20:00:45.123Z')).toBe('2027-03-02T01:30');
  });

  it('turns a picked local time into an ISO time', () => {
    expect(fromLocalInput('2027-03-02T01:30')).toBe('2027-03-01T20:00:00.000Z');
  });

  it.each(['', '2027-03-02', '2027-02-30T10:00', '2027-03-02T25:00', '0027-03-02T10:00'])(
    'gives nothing for %j',
    (value) => {
      expect(fromLocalInput(value)).toBeUndefined();
    },
  );
});
