import { Router } from 'express';
import type { RequestHandler } from 'express';
import { validate } from '../../middleware/validate.js';
import type { AuthController } from './auth.controller.js';
import { loginSchema, registerSchema } from './auth.schemas.js';

export interface AuthRouterDependencies {
  controller: AuthController;
  /** Protects the routes that need a signed-in user. */
  authenticate: RequestHandler;
  /** Slows down password guessing. Applied to register and login only. */
  rateLimiter: RequestHandler;
}

/** Routes mounted at /api/auth. */
export function createAuthRouter({
  controller,
  authenticate,
  rateLimiter,
}: AuthRouterDependencies): Router {
  const router = Router();

  // The limiter runs first, so invalid requests count against the limit too.
  router.post('/register', rateLimiter, validate(registerSchema), controller.register);
  router.post('/login', rateLimiter, validate(loginSchema), controller.login);
  router.get('/me', authenticate, controller.me);

  return router;
}
