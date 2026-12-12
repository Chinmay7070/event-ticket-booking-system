import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { AppConfig } from '../config/env.js';
import { AppError } from '../shared/errors/app-error.js';

/**
 * Limits how often one client (by IP) can call the routes it is mounted on:
 * AUTH_RATE_LIMIT_MAX requests per AUTH_RATE_LIMIT_WINDOW_MS (default 10 per
 * 15 minutes). Mount it on register and login only.
 *
 * It is one limiter instance, so register and login share a single counter
 * per client. Counters live in memory, which is right for one server process.
 * The 429 goes through the central error handler, so it has the standard
 * { error: { code, message } } shape. Retry-After and the standard RateLimit
 * headers tell the client when to try again.
 */
export function createAuthRateLimiter(
  config: Pick<AppConfig, 'authRateLimitMax' | 'authRateLimitWindowMs'>,
): RequestHandler {
  return rateLimit({
    windowMs: config.authRateLimitWindowMs,
    limit: config.authRateLimitMax,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new AppError(429, 'RATE_LIMITED', 'Too many requests, please try again later'));
    },
  });
}
