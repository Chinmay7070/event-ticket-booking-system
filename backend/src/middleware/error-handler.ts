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

interface BodyParserError {
  status: number;
  type?: unknown;
}

/**
 * express.json() raises http-errors: a status, and expose=true when the fault is
 * the client's. Requiring both keeps an unrelated error that merely has a
 * status (say, from a call to another service) a 500.
 */
function isBodyParserClientError(err: unknown): err is BodyParserError {
  if (typeof err !== 'object' || err === null || !('status' in err) || !('expose' in err)) {
    return false;
  }
  const { status, expose } = err;
  return expose === true && typeof status === 'number' && status >= 400 && status < 500;
}

/** Fixed texts: the parser's own messages can echo the request body. */
function describeBodyError({ status, type }: BodyParserError): [code: string, message: string] {
  if (status === 413) {
    return ['PAYLOAD_TOO_LARGE', 'Request body is too large'];
  }
  if (status === 415) {
    return ['UNSUPPORTED_MEDIA_TYPE', 'Unsupported charset or content encoding'];
  }
  if (type === 'entity.parse.failed') {
    return ['INVALID_JSON', 'Request body is not valid JSON'];
  }
  return ['BAD_REQUEST', 'The request body could not be read'];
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

    // Errors raised by express.json() are not AppErrors, but carry a 4xx status.
    if (isBodyParserClientError(err)) {
      res.status(err.status).json(toBody(...describeBodyError(err)));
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
