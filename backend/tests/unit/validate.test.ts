import express from 'express';
import type { Express, RequestHandler } from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createErrorHandler } from '../../src/middleware/error-handler.js';
import { validate } from '../../src/middleware/validate.js';

const silentLogger = { error: vi.fn(), warn: vi.fn() };

/** A tiny app: one route with the given middleware, and a handler that echoes what it received. */
function buildApp(path: string, ...middleware: RequestHandler[]): Express {
  const app = express();
  app.use(express.json());
  app.post(path, ...middleware, (req, res) => {
    res.status(200).json({ body: req.body, query: req.query, params: req.params });
  });
  app.use(createErrorHandler(silentLogger));
  return app;
}

const bodySchema = z.object({
  name: z.string().trim().min(2, 'must be at least 2 characters'),
  age: z.number().int('must be a whole number'),
});

describe('validate(schema) on the body', () => {
  const app = buildApp('/things', validate(bodySchema));

  it('passes the parsed body to the handler: trimmed, with unknown fields stripped', async () => {
    const response = await request(app)
      .post('/things')
      .send({ name: '  Asha  ', age: 30, role: 'ADMIN' });

    expect(response.status).toBe(200);
    expect(response.body.body).toEqual({ name: 'Asha', age: 30 });
  });

  it('answers 400 in the standard error format with one detail per bad field', async () => {
    const response = await request(app).post('/things').send({ name: 'A', age: 1.5 });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: [
          { path: 'name', message: 'must be at least 2 characters' },
          { path: 'age', message: 'must be a whole number' },
        ],
      },
    });
  });

  it('reports a missing field by name', async () => {
    const response = await request(app).post('/things').send({ name: 'Asha' });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([expect.objectContaining({ path: 'age' })]);
  });

  it('answers 400 when no body is sent at all', async () => {
    const response = await request(app).post('/things');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('uses dotted paths for nested fields', async () => {
    const nested = buildApp(
      '/nested',
      validate(z.object({ address: z.object({ city: z.string().min(1) }) })),
    );

    const response = await request(nested)
      .post('/nested')
      .send({ address: { city: '' } });

    expect(response.body.error.details).toEqual([
      expect.objectContaining({ path: 'address.city' }),
    ]);
  });

  it('does not run the handler or echo submitted values when validation fails', async () => {
    const handler = vi.fn<RequestHandler>((_req, res) => {
      res.sendStatus(200);
    });
    const guarded = express();
    guarded.use(express.json());
    guarded.post('/things', validate(bodySchema), handler);
    guarded.use(createErrorHandler(silentLogger));

    const response = await request(guarded)
      .post('/things')
      .send({ name: 'distinctive-secret-value', age: 'old' });

    expect(response.status).toBe(400);
    expect(handler).not.toHaveBeenCalled();
    expect(response.text).not.toContain('distinctive-secret-value');
  });
});

describe('validate(schema, "query")', () => {
  const querySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    q: z.string().trim().optional(),
  });
  const app = buildApp('/search', validate(querySchema, 'query'));

  it('gives the handler the parsed query: coerced, defaulted and stripped', async () => {
    const response = await request(app).post('/search?page=3&q=%20rock%20&extra=1');

    expect(response.status).toBe(200);
    expect(response.body.query).toEqual({ page: 3, q: 'rock' });
  });

  it('applies defaults when the query is empty', async () => {
    const response = await request(app).post('/search');

    expect(response.body.query).toEqual({ page: 1 });
  });

  it('answers 400 for an invalid query value', async () => {
    const response = await request(app).post('/search?page=0');

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([expect.objectContaining({ path: 'page' })]);
  });
});

describe('validate(schema, "params")', () => {
  const paramsSchema = z.object({ id: z.uuid('must be a valid id') });
  const app = buildApp('/things/:id', validate(paramsSchema, 'params'));

  it('lets a valid id through to the handler', async () => {
    const id = '5f1c2f9e-3a77-4a52-9d1e-0c2b7a1d9e11';

    const response = await request(app).post(`/things/${id}`);

    expect(response.status).toBe(200);
    expect(response.body.params).toEqual({ id });
  });

  it('answers 400 for an id that is not a UUID', async () => {
    const response = await request(app).post('/things/not-a-uuid');

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([{ path: 'id', message: 'must be a valid id' }]);
  });
});

describe('validate used several times on one route', () => {
  it('validates params, query and body independently', async () => {
    const app = buildApp(
      '/things/:id',
      validate(z.object({ id: z.coerce.number().int() }), 'params'),
      validate(z.object({ dry: z.stringbool().default(false) }), 'query'),
      validate(z.object({ tickets: z.number().int().min(1) })),
    );

    const response = await request(app).post('/things/7?dry=true').send({ tickets: 2 });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      params: { id: 7 },
      query: { dry: true },
      body: { tickets: 2 },
    });
  });
});
