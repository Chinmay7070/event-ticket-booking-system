import { Router } from 'express';
import type { RequestHandler } from 'express';
import { validate } from '../../middleware/validate.js';
import type { AuthController } from './auth.controller.js';
import { loginSchema, registerSchema } from './auth.schemas.js';

export interface AuthRouterDependencies {
  controller: AuthController;
  /** Protects the routes that need a signed-in user. */
  authenticate: RequestHandler;
}

/** Routes mounted at /api/auth. */
export function createAuthRouter({ controller, authenticate }: AuthRouterDependencies): Router {
  const router = Router();

  router.post('/register', validate(registerSchema), controller.register);
  router.post('/login', validate(loginSchema), controller.login);
  router.get('/me', authenticate, controller.me);

  return router;
}
