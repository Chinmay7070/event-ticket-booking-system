interface ErrorOptions {
  /** Overrides the default machine-readable code of a factory, e.g. EVENT_CODE_TAKEN. */
  code?: string;
  /** Extra structured information that is safe to show to the client. */
  details?: unknown;
}

/**
 * An error the API expects and is willing to show to the client.
 * Anything that is not an AppError is treated as a bug and answered with a
 * generic 500, so the message of an AppError must never contain internals.
 */
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }

  static badRequest(message: string, options: ErrorOptions = {}): AppError {
    return new AppError(400, options.code ?? 'BAD_REQUEST', message, options.details);
  }

  static unauthorized(message: string, options: ErrorOptions = {}): AppError {
    return new AppError(401, options.code ?? 'UNAUTHORIZED', message, options.details);
  }

  static forbidden(message: string, options: ErrorOptions = {}): AppError {
    return new AppError(403, options.code ?? 'FORBIDDEN', message, options.details);
  }

  static notFound(message: string, options: ErrorOptions = {}): AppError {
    return new AppError(404, options.code ?? 'NOT_FOUND', message, options.details);
  }

  static conflict(message: string, options: ErrorOptions = {}): AppError {
    return new AppError(409, options.code ?? 'CONFLICT', message, options.details);
  }
}
