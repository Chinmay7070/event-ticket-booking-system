import { describe, expect, it } from 'vitest';
import { readPage, toEventRequest } from './filters';

const request = (query: string) => toEventRequest(new URLSearchParams(query));

describe('toEventRequest', () => {
  it('uses the plain list when no filter is set', () => {
    expect(request('')).toEqual({ path: '/api/events', query: { page: 1, pageSize: 12 } });
    expect(request('page=3')).toEqual({ path: '/api/events', query: { page: 3, pageSize: 12 } });
  });

  it('searches with the URL filters converted to what the API expects', () => {
    expect(
      request(
        'name=rock&venue=arena&category=CONCERT&from=2027-03-01&to=2027-03-02' +
          '&minPrice=500&maxPrice=1999.99&page=2',
      ),
    ).toEqual({
      path: '/api/events/search',
      query: {
        name: 'rock',
        venue: 'arena',
        category: 'CONCERT',
        // Local days in Asia/Kolkata.
        from: '2027-02-28T18:30:00.000Z',
        to: '2027-03-02T18:29:59.999Z',
        minPricePaise: 50_000,
        maxPricePaise: 199_999,
        page: 2,
        pageSize: 12,
      },
    });
  });

  it('ignores blank and nonsense values from a hand-edited URL', () => {
    expect(request('name=+++&category=opera&from=soon&minPrice=-1&maxPrice=abc')).toEqual({
      path: '/api/events',
      query: { page: 1, pageSize: 12 },
    });
  });
});

describe('readPage', () => {
  it.each([
    ['', 1],
    ['page=4', 4],
    ['page=0', 1],
    ['page=-2', 1],
    ['page=1.5', 1],
    ['page=two', 1],
    ['page=99999999', 1],
  ])('reads "%s" as page %i', (query, page) => {
    expect(readPage(new URLSearchParams(query))).toBe(page);
  });
});
