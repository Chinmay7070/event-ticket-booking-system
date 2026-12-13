import { describe, expect, it } from 'vitest';
import { formatPaise, rupeesToPaise } from './money';

/** Intl uses a non-breaking space in some locales; compare on plain text. */
const plain = (text: string) => text.replace(/\s/g, '');

describe('formatPaise', () => {
  it('formats paise as rupees with Indian digit grouping', () => {
    expect(plain(formatPaise(15_000_000))).toBe('₹1,50,000');
  });

  it('shows paise only when there are any', () => {
    expect(plain(formatPaise(499_950))).toBe('₹4,999.50');
    expect(plain(formatPaise(499_900))).toBe('₹4,999');
  });

  it('formats a free ticket', () => {
    expect(plain(formatPaise(0))).toBe('₹0');
  });
});

describe('rupeesToPaise', () => {
  it('converts rupees typed by a user to whole paise', () => {
    expect(rupeesToPaise('1500')).toBe(150_000);
    expect(rupeesToPaise(' 0 ')).toBe(0);
  });

  it('rounds away floating point error', () => {
    // 19.99 * 100 is 1998.9999999999998 in floating point.
    expect(rupeesToPaise('19.99')).toBe(1999);
    expect(rupeesToPaise('0.125')).toBe(13);
  });

  it.each(['', '   ', 'abc', '-5', 'Infinity'])('gives nothing for %j', (input) => {
    expect(rupeesToPaise(input)).toBeUndefined();
  });
});
