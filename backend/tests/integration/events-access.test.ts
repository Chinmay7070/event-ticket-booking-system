import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { disconnectPrisma, getPrisma } from '../../src/shared/database/prisma.js';
import { createEvent } from '../helpers/builders.js';
import { resetDatabase } from '../helpers/database.js';
import { bearer, daysFromNow } from '../helpers/events-http.js';

const prisma = getPrisma();
const app = createApp();

/** One row per events endpoint. Bodies are valid, so only access control can refuse them. */
const ENDPOINTS: {
  method: 'get' | 'post' | 'put' | 'delete';
  path: (id: string) => string;
  body?: object;
  adminOnly: boolean;
  label: string;
}[] = [
  { label: 'GET /api/events', method: 'get', path: () => '/api/events', adminOnly: false },
  {
    label: 'GET /api/events/search',
    method: 'get',
    path: () => '/api/events/search',
    adminOnly: false,
  },
  {
    label: 'POST /api/events',
    method: 'post',
    path: () => '/api/events',
    body: {
      code: 'NEW-1',
      name: 'New Event',
      venue: 'Somewhere',
      category: 'CONCERT',
      startsAt: daysFromNow(5).toISOString(),
      ticketPricePaise: 100,
      seatsAvailable: 10,
    },
    adminOnly: true,
  },
  {
    label: 'PUT /api/events/:id',
    method: 'put',
    path: (id) => `/api/events/${id}`,
    body: { name: 'Renamed' },
    adminOnly: true,
  },
  {
    label: 'DELETE /api/events/:id',
    method: 'delete',
    path: (id) => `/api/events/${id}`,
    adminOnly: true,
  },
  {
    label: 'POST /api/events/:id/add-seats',
    method: 'post',
    path: (id) => `/api/events/${id}/add-seats`,
    body: { seats: 5 },
    adminOnly: true,
  },
];

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterAll(async () => {
  await disconnectPrisma();
});

describe('events access control', () => {
  it.each(ENDPOINTS)(
    '$label: 401 without a token, admin only: $adminOnly',
    async ({ method, path, body, adminOnly }) => {
      const event = await createEvent(prisma);
      const call = () => request(app)[method](path(event.id));

      const anonymous = await call().send(body);
      const user = await call().set('Authorization', bearer('USER')).send(body);

      expect(anonymous.status).toBe(401);
      expect(user.status).toBe(adminOnly ? 403 : 200);
      // Neither refused request changed anything.
      await expect(prisma.event.findMany()).resolves.toEqual([event]);
    },
  );
});
