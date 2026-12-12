import express from 'express';
import type { Express } from 'express';
import { createErrorHandler } from './middleware/error-handler.js';
import type { ErrorLogger } from './middleware/error-handler.js';
import { notFoundHandler } from './middleware/not-found.js';

export interface AppDependencies {
  logger?: ErrorLogger;
}

/**
 * Builds the Express application without starting a listener, so tests can
 * import it and talk to it through Supertest. src/server.ts starts the server.
 */
export function createApp({ logger = console }: AppDependencies = {}): Express {
  const app = express();

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  // Order matters: unknown routes first, then the central error handler last.
  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));

  return app;
}
