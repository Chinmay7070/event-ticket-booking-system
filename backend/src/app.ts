import express from 'express';
import type { Express } from 'express';

/**
 * Builds the Express application without starting a listener, so tests can
 * import it and talk to it through Supertest. src/server.ts starts the server.
 */
export function createApp(): Express {
  const app = express();

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  return app;
}
