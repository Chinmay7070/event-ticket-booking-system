import type { Request, RequestHandler } from 'express';
import type { ZodType } from 'zod';

/** The parts of a request that can be validated. */
export type RequestSource = 'body' | 'query' | 'params';

/**
 * Validates one part of the request against a Zod schema.
 *
 * On success the parsed result replaces the original, so handlers see trimmed,
 * coerced and defaulted values with unknown fields stripped. On failure the
 * ZodError goes to the central error handler, which answers 400 with one
 * { path, message } detail per invalid field.
 *
 * Use it once per part: validate(paramsSchema, 'params'), validate(bodySchema).
 */
export function validate(schema: ZodType, source: RequestSource = 'body'): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      next(result.error);
      return;
    }
    replace(req, source, result.data);
    next();
  };
}

function replace(req: Request, source: RequestSource, value: unknown): void {
  if (source === 'query') {
    // Express 5 defines req.query as a getter without a setter, so a plain
    // assignment would fail. Shadow it with an own property on this request.
    Object.defineProperty(req, 'query', {
      value,
      writable: true,
      configurable: true,
      enumerable: true,
    });
    return;
  }
  req[source] = value as never;
}
