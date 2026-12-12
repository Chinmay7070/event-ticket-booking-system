import type { RequestHandler, Router } from 'express';
import { createAuthenticate } from '../../middleware/authenticate.js';
import { createAuthRateLimiter } from '../../middleware/rate-limit.js';
import type { AppConfig } from '../../config/env.js';
import { createAuthController } from './auth.controller.js';
import { createAuthRouter } from './auth.routes.js';
import { createAuthService } from './auth.service.js';
import { createPasswordHasher } from './password-hasher.js';
import { createTokenService } from './token-service.js';
import type { UserRepository } from './user.repository.js';

export interface AuthModule {
  /** Mount at /api/auth. */
  router: Router;
  /** Protects a route. The events and bookings modules reuse it. */
  authenticate: RequestHandler;
}

/**
 * Wires the auth pieces together: config and the user repository in, a router
 * and the authenticate middleware out. This is the one place that picks the
 * real hasher and token service.
 */
export function createAuthModule(config: AppConfig, users: UserRepository): AuthModule {
  const hasher = createPasswordHasher(config.bcryptSaltRounds);
  const tokens = createTokenService({ secret: config.jwtSecret, expiresIn: config.jwtExpiresIn });
  const service = createAuthService({ users, hasher, tokens });
  const authenticate = createAuthenticate(tokens);

  return {
    router: createAuthRouter({
      controller: createAuthController(service),
      authenticate,
      rateLimiter: createAuthRateLimiter(config),
    }),
    authenticate,
  };
}
