import type { RequestHandler } from 'express';
import type { RegisterInput } from './auth.schemas.js';
import type { AuthService } from './auth.service.js';

export interface AuthController {
  register: RequestHandler;
}

/**
 * Thin HTTP layer: take the validated input, call the service, shape the
 * response. The validate() middleware has already parsed req.body, and the
 * business rules live in the service.
 */
export function createAuthController(service: AuthService): AuthController {
  return {
    async register(req, res) {
      const result = await service.register(req.body as RegisterInput);
      res.status(201).json(result);
    },
  };
}
