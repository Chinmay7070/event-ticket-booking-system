import type { RequestHandler } from 'express';
import { AppError } from '../shared/errors/app-error.js';

/** Last route handler: anything that reached it matched no route. */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(AppError.notFound(`Route ${req.method} ${req.path} not found`));
};
