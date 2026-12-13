import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createErrorHandler } from '../../src/middleware/error-handler.js';
import { notFoundHandler } from '../../src/middleware/not-found.js';
import { AppError } from '../../src/shared/errors/app-error.js';

/** Builds a tiny app whose only route throws whatever the test hands it. */
function buildApp(thrower: () => never) {
  const logger = { error: vi.fn(), warn: vi.fn() };
  const app = express();
  app.get('/boom', () => {
    thrower();
  });
  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));
  return { app, logger };
}

describe('error handler', () => {
  it('turns an AppError into the standard JSON shape', async () => {
    const { app } = buildApp(() => {
      throw new AppError(409, 'EVENT_CODE_TAKEN', 'Event code already exists');
    });

    const response = await request(app).get('/boom');

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: 'EVENT_CODE_TAKEN', message: 'Event code already exists' },
    });
  });

  it('includes details when the AppError has them', async () => {
    const { app } = buildApp(() => {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid input', [{ path: 'seats' }]);
    });

    const response = await request(app).get('/boom');

    expect(response.body.error.details).toEqual([{ path: 'seats' }]);
  });

  it('maps a Zod error to 400 VALIDATION_ERROR with one detail per issue', async () => {
    const { app } = buildApp(() => {
      z.object({ tickets: z.number().int().min(1) }).parse({ tickets: 0 });
      throw new Error('unreachable');
    });

    const response = await request(app).get('/boom');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.message).toBe('Request validation failed');
    expect(response.body.error.details).toEqual([
      expect.objectContaining({ path: 'tickets', message: expect.any(String) }),
    ]);
  });

  it('returns a generic 500 for unknown errors without leaking internals', async () => {
    const { app, logger } = buildApp(() => {
      throw new Error('connection to db-host-7 refused, password=hunter2');
    });

    const response = await request(app).get('/boom');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
    });
    expect(JSON.stringify(response.body)).not.toContain('hunter2');
    expect(JSON.stringify(response.body)).not.toContain('stack');
    // The real cause is still recorded server-side.
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it('does not take a status from an error that is not meant for clients', async () => {
    // For example a failed call to another service that carries its own status.
    const { app } = buildApp(() => {
      throw Object.assign(new Error('upstream said no'), { status: 401 });
    });

    const response = await request(app).get('/boom');

    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe('INTERNAL_ERROR');
  });

  it('does not leak a stack trace in production', async () => {
    const original = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const { app } = buildApp(() => {
        throw new Error('boom');
      });

      const response = await request(app).get('/boom');

      expect(response.status).toBe(500);
      expect(response.text).not.toMatch(/at .*\.ts/);
    } finally {
      process.env.NODE_ENV = original;
    }
  });

  it('returns the standard shape for unknown routes', async () => {
    const { app } = buildApp(() => {
      throw new Error('unused');
    });

    const response = await request(app).get('/nope');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'Route GET /nope not found' },
    });
  });
});
