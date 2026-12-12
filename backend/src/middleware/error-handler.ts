import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../shared/errors/app-error.js';

/** The part of a logger the error handler needs. pino's Logger satisfies it. */
export interface ErrorLogger {
  error(context: object, message?: string): void;
  warn(context: object, message?: string): void;
}

/** The one JSON shape every error response uses. */
interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

function toBody(code: string, message: string, details?: unknown): ErrorBody {
  return { error: details === undefined ? { code, message } : { code, message, details } };
}

function getBodyParserErrorType(err: unknown): string | undefined {
  if (typeof err === 'object' && err !== null && 'type' in err && typeof err.type === 'string') {
    return err.type;
  }
  return undefined;
}

/**
 * Central error handler, registered after all routes.
 * - AppError: sent as-is, because its message is meant for the client.
 * - ZodError: 400 with one detail per invalid field.
 * - Anything else: a generic 500. The real error is logged but never sent,
 *   so stack traces and internal messages cannot reach the client.
 */
export function createErrorHandler(logger: ErrorLogger): ErrorRequestHandler {
  return (err, req, res, next) => {
    // If the response has already started, Express must close the connection.
    if (res.headersSent) {
      next(err);
      return;
    }

    if (err instanceof AppError) {
      res.status(err.statusCode).json(toBody(err.code, err.message, err.details));
      return;
    }

    // Errors raised by express.json() carry a `type` instead of being AppErrors.
    // Their own messages can echo the request body, so fixed text is sent.
    const bodyParserType = getBodyParserErrorType(err);
    if (bodyParserType === 'entity.too.large') {
      res.status(413).json(toBody('PAYLOAD_TOO_LARGE', 'Request body is too large'));
      return;
    }
    if (bodyParserType === 'entity.parse.failed') {
      res.status(400).json(toBody('INVALID_JSON', 'Request body is not valid JSON'));
      return;
    }

    if (err instanceof ZodError) {
      const details = err.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      res.status(400).json(toBody('VALIDATION_ERROR', 'Request validation failed', details));
      return;
    }

    logger.error({ err, method: req.method, path: req.path }, 'Unhandled error');
    res.status(500).json(toBody('INTERNAL_ERROR', 'Internal server error'));
  };
}
