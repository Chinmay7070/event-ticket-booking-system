import type { DestinationStream, Logger, LoggerOptions } from 'pino';
import { pino } from 'pino';

export type { Logger };

/** Field names whose values must never be written to a log. */
const SENSITIVE_FIELDS = [
  'password',
  'passwordHash',
  'token',
  'accessToken',
  'refreshToken',
  'jwt',
  'authorization',
  'cookie',
  'secret',
];

/**
 * pino wildcards match exactly one level, so each name is listed at the top
 * level, one level down (body.password) and two levels down
 * (req.body.password). The headers paths cover request logs.
 */
const REDACT_PATHS = [
  ...SENSITIVE_FIELDS,
  ...SENSITIVE_FIELDS.map((field) => `*.${field}`),
  ...SENSITIVE_FIELDS.map((field) => `*.*.${field}`),
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
];

export interface LoggerSettings {
  level: LoggerOptions['level'];
  /** Where to write. Defaults to stdout; tests pass a stream to capture output. */
  stream?: DestinationStream;
}

/** Creates the application logger with sensitive fields replaced by [REDACTED]. */
export function createLogger({ level, stream }: LoggerSettings): Logger {
  return pino(
    {
      level,
      redact: { paths: REDACT_PATHS, censor: '[REDACTED]' },
    },
    stream,
  );
}
