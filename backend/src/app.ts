import cors from 'cors';
import express from 'express';
import type { Express } from 'express';
import helmet from 'helmet';
import { getConfig } from './config/env.js';
import type { AppConfig } from './config/env.js';
import { createErrorHandler } from './middleware/error-handler.js';
import type { ErrorLogger } from './middleware/error-handler.js';
import { notFoundHandler } from './middleware/not-found.js';
import { createAuthModule } from './modules/auth/auth.module.js';
import { createUserRepository } from './modules/auth/user.repository.js';
import type { UserRepository } from './modules/auth/user.repository.js';
import { createBookingsModule } from './modules/bookings/booking.module.js';
import { createBookingRepository } from './modules/bookings/booking.repository.js';
import { createEventRepository } from './modules/events/event.repository.js';
import { createEventsModule } from './modules/events/event.module.js';
import { getPrisma } from './shared/database/prisma.js';
import { createLogger } from './shared/logger/logger.js';
import { systemClock } from './shared/utils/clock.js';

/** Largest JSON body the API accepts. Event and booking payloads are tiny. */
const JSON_BODY_LIMIT = '100kb';

export interface AppDependencies {
  config?: AppConfig;
  logger?: ErrorLogger;
  /** Defaults to the Prisma repository. Tests can pass a fake. */
  userRepository?: UserRepository;
}

/**
 * Builds the Express application without starting a listener, so tests can
 * import it and talk to it through Supertest. src/server.ts starts the server.
 * Dependencies are injectable so tests can pass their own config and logger.
 */
export function createApp(dependencies: AppDependencies = {}): Express {
  const config = dependencies.config ?? getConfig();
  const logger = dependencies.logger ?? createLogger({ level: config.logLevel });

  const app = express();

  app.use(helmet());
  // Only origins on the allowlist get CORS headers; others are left to the
  // browser to block. The token travels in a header, so no cookies are allowed.
  app.use(
    cors({
      origin: config.corsOrigins,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );
  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  const auth = createAuthModule(
    config,
    dependencies.userRepository ?? createUserRepository(getPrisma()),
  );
  app.use('/api/auth', auth.router);

  const events = createEventsModule({
    events: createEventRepository(getPrisma()),
    clock: systemClock,
    authenticate: auth.authenticate,
  });
  app.use('/api/events', events.router);

  // Booking routes span /api/events/:id/book and /api/bookings, so they mount at /api.
  const bookings = createBookingsModule({
    bookings: createBookingRepository(getPrisma()),
    clock: systemClock,
    authenticate: auth.authenticate,
  });
  app.use('/api', bookings.router);

  // Order matters: unknown routes first, then the central error handler last.
  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));

  return app;
}
