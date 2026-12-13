import type { Request, RequestHandler } from 'express';
import type { AuthUser } from '../modules/auth/auth.types.js';
import type { TokenService } from '../modules/auth/token-service.js';
import { AppError } from '../shared/errors/app-error.js';

declare module 'express-serve-static-core' {
  interface Request {
    /** Set by authenticate() from the verified token. Never read from the client. */
    user?: AuthUser;
  }
}

/** "Bearer <token>": one space, then a token with no whitespace. The scheme is case-insensitive. */
const BEARER_PATTERN = /^Bearer (\S+)$/i;

/**
 * Protects a route. Reads "Authorization: Bearer <token>", verifies it, and
 * sets req.user to { id, role } taken from the token claims. A missing or
 * malformed header, or a token that is expired, forged or otherwise invalid,
 * ends in a 401 through the central error handler.
 */
export function createAuthenticate(tokens: Pick<TokenService, 'verify'>): RequestHandler {
  return (req, _res, next) => {
    const header = req.headers.authorization;
    if (header === undefined) {
      next(AppError.unauthorized('Authentication required'));
      return;
    }

    const token = BEARER_PATTERN.exec(header)?.[1];
    if (token === undefined) {
      next(AppError.unauthorized('Authorization header must be "Bearer <token>"'));
      return;
    }

    try {
      const { sub, role } = tokens.verify(token);
      req.user = { id: sub, role };
    } catch (error) {
      // The token service throws a 401 AppError for bad tokens. Anything else is
      // a bug and goes to the error handler as it is.
      next(error);
      return;
    }
    next();
  };
}

/**
 * The signed-in user of a protected route. Throws a 401 when there is none, so
 * a route mounted without authenticate() fails closed.
 */
export function authenticatedUser(req: Request): AuthUser {
  if (!req.user) {
    throw AppError.unauthorized('Authentication required');
  }
  return req.user;
}
