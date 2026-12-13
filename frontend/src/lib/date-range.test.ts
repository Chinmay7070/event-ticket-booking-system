import { describe, expect, it } from 'vitest';
import { toDateRange } from './date-range';

// The tests run in Asia/Kolkata (UTC+05:30), set in vite.config.ts.
describe('toDateRange', () => {
  it('turns picked dates into the local start and end of day', () => {
    expect(toDateRange('2027-03-01', '2027-03-02')).toEqual({
      from: '2027-02-28T18:30:00.000Z',
      to: '2027-03-02T18:29:59.999Z',
    });
  });

  it('covers one whole day when both dates are the same', () => {
    const { from, to } = toDateRange('2027-03-01', '2027-03-01');

    expect(Date.parse(to!) - Date.parse(from!)).toBe(24 * 60 * 60 * 1000 - 1);
  });

  it('leaves out an end that was not picked', () => {
    expect(toDateRange('2027-03-01', '')).toEqual({ from: '2027-02-28T18:30:00.000Z' });
    expect(toDateRange(undefined, '2027-03-01')).toEqual({ to: '2027-03-01T18:29:59.999Z' });
  });

  it.each(['soon', '2027-13-01', '2027-02-30', '2027-3-1'])(
    'ignores %j, which is not a real date',
    (input) => {
      expect(toDateRange(input, input)).toEqual({});
    },
  );
});
