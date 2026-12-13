import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import type { Prisma } from '../../src/generated/prisma/client.js';
import { disconnectPrisma, getPrisma } from '../../src/shared/database/prisma.js';
import { createEvent } from '../helpers/builders.js';
import { resetDatabase } from '../helpers/database.js';
import { bearer, daysFromNow } from '../helpers/events-http.js';

const prisma = getPrisma();
const app = createApp();

const get = (path: string, query: Record<string, string> = {}) =>
  request(app).get(path).query(query).set('Authorization', bearer('USER'));

const codesOf = (body: { events: { code: string }[] }) => body.events.map((event) => event.code);

const soon = daysFromNow(10);
const later = daysFromNow(20);
const latest = daysFromNow(30);

/** Every test here only reads, so the events are created once. */
const EVENTS: Partial<Prisma.EventUncheckedCreateInput>[] = [
  { code: 'PAST', name: 'Rock Yesterday', startsAt: daysFromNow(-1) },
  // B and A start at the same moment, so the code decides their order.
  { code: 'B-ROCK', name: 'Rock Night', venue: 'City Arena', startsAt: soon },
  { code: 'A-TALK', name: 'Dev Talks', category: 'CONFERENCE', startsAt: soon },
  { code: 'C-JAZZ', name: '100% Jazz', ticketPricePaise: 20_000, startsAt: later },
  { code: 'D-GAME', name: 'Cup_Final', venue: 'Hall \\ One', category: 'SPORTS', startsAt: latest },
];

beforeAll(async () => {
  await resetDatabase(prisma);
  for (const event of EVENTS) {
    await createEvent(prisma, event);
  }
});

afterAll(async () => {
  await disconnectPrisma();
});

describe('GET /api/events', () => {
  it('lists upcoming events only, sorted by start time and then code', async () => {
    const response = await get('/api/events');

    expect(response.status).toBe(200);
    expect(codesOf(response.body)).toEqual(['A-TALK', 'B-ROCK', 'C-JAZZ', 'D-GAME']);
    expect(response.body.pagination).toEqual({ page: 1, pageSize: 20, total: 4, totalPages: 1 });
    expect(Object.keys(response.body.events[0]).sort()).toEqual(
      [
        'category',
        'code',
        'createdAt',
        'id',
        'name',
        'seatsAvailable',
        'startsAt',
        'ticketPricePaise',
        'updatedAt',
        'venue',
      ].sort(),
    );
    expect(response.body.events[0].startsAt).toBe(soon.toISOString());
  });

  it('returns one page at a time', async () => {
    const response = await get('/api/events', { page: '2', pageSize: '3' });

    expect(codesOf(response.body)).toEqual(['D-GAME']);
    expect(response.body.pagination).toEqual({ page: 2, pageSize: 3, total: 4, totalPages: 2 });
  });
});

describe('GET /api/events/search', () => {
  const cases: [string, Record<string, string>, string[]][] = [
    ['name, ignoring case', { name: 'rOcK' }, ['B-ROCK']],
    ['venue', { venue: 'city' }, ['B-ROCK']],
    ['category', { category: 'conference' }, ['A-TALK']],
    [
      'date range, both ends included',
      { from: later.toISOString(), to: latest.toISOString() },
      ['C-JAZZ', 'D-GAME'],
    ],
    ['price range', { minPricePaise: '20000', maxPricePaise: '20000' }, ['C-JAZZ']],
    ['several filters together', { name: 'a', category: 'SPORTS' }, ['D-GAME']],
    [
      'a from in the past, which still hides past events',
      { name: 'rock', from: daysFromNow(-30).toISOString() },
      ['B-ROCK'],
    ],
  ];

  it.each(cases)('filters by %s', async (_label, query, expected) => {
    const response = await get('/api/events/search', query);

    expect(response.status).toBe(200);
    expect(codesOf(response.body)).toEqual(expected);
    expect(response.body.pagination.total).toBe(expected.length);
  });

  it('treats %, _ and \\ as ordinary characters, not wildcards', async () => {
    expect(codesOf((await get('/api/events/search', { name: '%' })).body)).toEqual(['C-JAZZ']);
    expect(codesOf((await get('/api/events/search', { name: '_' })).body)).toEqual(['D-GAME']);
    expect(codesOf((await get('/api/events/search', { venue: '\\' })).body)).toEqual(['D-GAME']);
  });

  it('answers 400 for a range that is back to front', async () => {
    const response = await get('/api/events/search', { minPricePaise: '2', maxPricePaise: '1' });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([
      expect.objectContaining({ path: 'minPricePaise' }),
    ]);
  });
});
