import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import type { AuthController } from './auth.controller.js';
import { registerSchema } from './auth.schemas.js';

/** Routes mounted at /api/auth. */
export function createAuthRouter(controller: AuthController): Router {
  const router = Router();

  router.post('/register', validate(registerSchema), controller.register);

  return router;
}
