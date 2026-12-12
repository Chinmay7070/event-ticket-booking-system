import type { RequestHandler } from 'express';
import type { Role } from '../modules/auth/auth.types.js';
import { AppError } from '../shared/errors/app-error.js';

/**
 * Allows the request only when the authenticated user has one of the given
 * roles. Mount it after authenticate(): requireRole('ADMIN') answers 403 to a
 * signed-in user without that role, and 401 when nobody is signed in.
 */
export function requireRole(...allowedRoles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(AppError.unauthorized('Authentication required'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(AppError.forbidden('You do not have permission to do this'));
      return;
    }
    next();
  };
}
